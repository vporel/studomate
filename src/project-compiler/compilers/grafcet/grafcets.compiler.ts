import { ASTNode } from "@/expression-language/ast/nodes/ast-node";
import { TimerNode } from "@/expression-language/ast/nodes/blocks";
import ExpressionsBuilder from "@/expression-language/ast/builders/expressions.builder";
import IdentifiersBuilder from "@/expression-language/ast/builders/identifiers.builder";
import StatementsBuilder from "@/expression-language/ast/builders/statements.builder";
import NotationCompiler, {
	NotationCompilationOutput,
	ObservableVariableRef,
} from "@/project-compiler/notation-compiler";
import { PreCompiledProject } from "@/project-pre-compiler/project.pre-compiler";
import {
	isPreCompiledGrafcet,
	PreCompiledGrafcet,
} from "@/project-pre-compiler/pre-compilers/grafcet/grafcet.pre-compiler";
import PLCRoutine from "@/simulator/core/plc/plc-routine";
import GrafcetCompiler from "./grafcet.compiler";

/**
 * Compiles all the grafcets of a project and their project-level artefacts:
 *
 * - one routine per grafcet (transitions + actions), scanned directly on each cycle. A grafcet
 *   with macro-steps shares it with their expansions (see `GrafcetCompiler.compileFamily`);
 * - the macro-step routine (`XMn := XEn OR Xa OR ... OR XSn OR XM<nested>`), the innermost
 *   expansions first, scanned after the grafcet routines;
 * - the level outputs routine (`M := Xa OR Xb ...`, continuous boolean actions), grouped by
 *   variable across all grafcets: an output carried by several steps stays true as long as one
 *   of them is active. Scanned after the grafcet and macro-step routines, before the memos;
 * - the memo routine (`Xi_memo := Xi` for every step of every grafcet, and the same for each
 *   `XMn`), scanned after all the grafcet routines so that each of them has read the same
 *   situation: simultaneous clearing across grafcets (rule 3, see
 *   `ProjectPreCompiler.rebindStepReferencesToMemos`);
 * - the initialization routine (activates the initial steps of each network of each grafcet
 *   when no step of that network is active), scanned after the memos (see
 *   `GrafcetCompiler.buildInitializationNodes`);
 * - the observation routine (`receptivityVariable := <receptivity>` for each transition),
 *   scanned last, once all the real routines have run (final step states, up-to-date timer
 *   outputs).
 */
type GrafcetEntry = readonly [string, PreCompiledGrafcet];

/** The members of a grafcet family: the grafcet and the expansions reached from its macro-steps,
 * each one after the grafcet holding its macro-step. */
function collectFamily(
	rootId: string,
	grafcetsById: Map<string, PreCompiledGrafcet>,
	visited: Set<string>,
): PreCompiledGrafcet[] {
	const grafcet = grafcetsById.get(rootId);
	if (!grafcet || visited.has(rootId)) return [];
	visited.add(rootId);
	return [
		grafcet,
		...Array.from(grafcet.macroSteps.values()).flatMap((macroStep) =>
			collectFamily(macroStep.expansionId, grafcetsById, visited),
		),
	];
}

/** The families of the project, keyed by the id of the grafcet that is no expansion. */
function buildFamilies(
	grafcets: GrafcetEntry[],
): [string, PreCompiledGrafcet[]][] {
	const grafcetsById = new Map(grafcets);
	const visited = new Set<string>();
	return grafcets
		.filter(([, grafcet]) => !grafcet.macroExpansion)
		.map(([id]) => [id, collectFamily(id, grafcetsById, visited)]);
}

/** `XMn := <steps of the expansion> OR <XM of its macro-steps>`, the innermost expansions first. */
function buildMacroActivityNodes(grafcets: GrafcetEntry[]): ASTNode[] {
	const grafcetsById = new Map(grafcets);
	const visited = new Set<string>();
	const nodes: ASTNode[] = [];
	const visit = (id: string) => {
		const grafcet = grafcetsById.get(id);
		if (!grafcet || visited.has(id)) return;
		visited.add(id);
		const nested = Array.from(grafcet.macroSteps.values());
		nested.forEach((macroStep) => visit(macroStep.expansionId));
		if (!grafcet.macroExpansion) return;
		const activities: ASTNode[] = [
			...Array.from(grafcet.steps.values(), (step) => step.node),
			...nested.map((macroStep) => macroStep.activityNode),
		];
		nodes.push(
			StatementsBuilder.buildAssignStatementNode(
				grafcet.macroExpansion.activityNode,
				activities.length === 1
					? activities[0]
					: ExpressionsBuilder.buildChainedLogicalExpressionNode(
							"OR",
							activities,
						),
			),
		);
	};
	grafcets.forEach(([id]) => visit(id));
	return nodes;
}

export default class GrafcetsCompiler implements NotationCompiler {
	compile(preCompiledProject: PreCompiledProject): NotationCompilationOutput {
		const grafcets: GrafcetEntry[] = Object.entries(
			preCompiledProject.programs,
		).flatMap(([programId, program]) =>
			program && isPreCompiledGrafcet(program)
				? [[programId, program] as const]
				: [],
		);

		const routinesById: Record<string, PLCRoutine> = {};
		const scanRoutines: PLCRoutine[] = [];
		const timers: TimerNode[] = [];

		for (const [rootId, members] of buildFamilies(grafcets)) {
			const compiled = GrafcetCompiler.compileFamily(members);
			timers.push(...compiled.timers);
			const routine = PLCRoutine.fromNodes(compiled.nodes);
			routinesById[rootId] = routine;
			scanRoutines.push(routine);
		}

		const macroActivityNodes = buildMacroActivityNodes(grafcets);
		if (macroActivityNodes.length > 0) {
			scanRoutines.push(PLCRoutine.fromNodes(macroActivityNodes));
		}

		const stepsByOutput = new Map<string, ASTNode[]>();
		for (const [, grafcet] of grafcets) {
			for (const action of grafcet.actions.values()) {
				if (!action) continue;
				const step = grafcet.steps.get(action.stepId);
				if (!step) continue;
				for (const mnemonic of action.levelOutputs) {
					const stepNodes = stepsByOutput.get(mnemonic) ?? [];
					stepNodes.push(step.node);
					stepsByOutput.set(mnemonic, stepNodes);
				}
			}
		}
		const levelNodes: ASTNode[] = [];
		for (const [mnemonic, stepNodes] of stepsByOutput) {
			levelNodes.push(
				StatementsBuilder.buildAssignStatementNode(
					IdentifiersBuilder.buildIdentifierNode(mnemonic),
					stepNodes.length === 1
						? stepNodes[0]
						: ExpressionsBuilder.buildChainedLogicalExpressionNode(
								"OR",
								stepNodes,
							),
				),
			);
		}
		if (levelNodes.length > 0) {
			scanRoutines.push(PLCRoutine.fromNodes(levelNodes));
		}

		const stepMemoNodes: ASTNode[] = [];
		for (const [, grafcet] of grafcets) {
			for (const [stepId, memo] of grafcet.stepsMemos) {
				const step = grafcet.steps.get(stepId);
				if (!step) continue;
				stepMemoNodes.push(
					StatementsBuilder.buildAssignStatementNode(memo.node, step.node),
				);
			}
			if (grafcet.macroExpansion) {
				const { activityMemo, activityNode } = grafcet.macroExpansion;
				stepMemoNodes.push(
					StatementsBuilder.buildAssignStatementNode(
						activityMemo.node,
						activityNode,
					),
				);
			}
		}
		if (stepMemoNodes.length > 0) {
			scanRoutines.push(PLCRoutine.fromNodes(stepMemoNodes));
		}

		const initNodes: ASTNode[] = [];
		for (const [, grafcet] of grafcets) {
			initNodes.push(...GrafcetCompiler.buildInitializationNodes(grafcet));
		}
		if (initNodes.length > 0) {
			scanRoutines.push(PLCRoutine.fromNodes(initNodes));
		}

		const observableExpressionVariableIds: Record<
			string,
			ObservableVariableRef[]
		> = {};
		// Each observation evaluates the receptivity alone, so that the simulation shows it true
		// even when the upstream step is inactive or another transition has priority. It is not
		// the transition's `fired` variable, which also requires those conditions: the two
		// values differ and cannot stand in for each other.
		const observationNodes: ASTNode[] = [];
		for (const [, grafcet] of grafcets) {
			for (const [sourceId, observation] of grafcet.transitionObservations) {
				(observableExpressionVariableIds[sourceId] ??= []).push({
					variableId: observation.variable.getId(),
					label: null,
				});
				observationNodes.push(
					StatementsBuilder.buildAssignStatementNode(
						IdentifiersBuilder.buildIdentifierNode(
							observation.variable.getName(),
						),
						observation.node,
					),
				);
			}
			for (const [transitionId, transition] of grafcet.transitions) {
				for (const timerVar of transition.timerElapsedVariables) {
					(observableExpressionVariableIds[transitionId] ??= []).push({
						variableId: timerVar.variableId,
						label: timerVar.label,
					});
				}
			}
		}
		const trailingRoutines =
			observationNodes.length > 0
				? [PLCRoutine.fromNodes(observationNodes)]
				: [];

		return {
			routinesById,
			scanRoutines,
			trailingRoutines,
			timers,
			counters: [],
			observableExpressionVariableIds,
		};
	}
}
