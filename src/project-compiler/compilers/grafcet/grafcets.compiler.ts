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
import { isPreCompiledGrafcet } from "@/project-pre-compiler/pre-compilers/grafcet/grafcet.pre-compiler";
import PLCRoutine from "@/simulator/core/plc/plc-routine";
import GrafcetCompiler from "./grafcet.compiler";

/**
 * Compile tous les grafcets d'un projet et leurs artefacts de niveau projet :
 *
 * - une routine par grafcet (transitions + actions), scannée directement chaque cycle ;
 * - la routine des sorties en niveau (`M := Xa OR Xb ...`, actions booléennes continues), groupées
 *   par variable à travers tous les grafcets : une sortie portée par plusieurs étapes reste vraie
 *   tant que l'une d'elles est active. Scannée après les routines de grafcet et avant les mémos ;
 * - la routine d'assignation des mémos d'étape (`Xi_memo := Xi` pour toutes les étapes de tous
 *   les grafcets), scannée après toutes les routines de grafcet pour que chacune ait lu la même
 *   situation — franchissements simultanés entre grafcets (règle 3, voir
 *   `ProjectPreCompiler.rebindStepReferencesToMemos`) ;
 * - la routine d'amorçage (active les étapes initiales de chaque réseau de chaque grafcet si
 *   aucune étape de ce réseau n'est active), scannée après celle des mémos (voir `GrafcetCompiler.buildInitializationNodes`) ;
 * - la routine d'observation (`varRéceptivité := <réceptivité>` par transition), scannée en
 *   dernier une fois toutes les routines réelles passées (état des étapes final, sorties de
 *   tempo à jour).
 */
export default class GrafcetsCompiler implements NotationCompiler {
	compile(preCompiledProject: PreCompiledProject): NotationCompilationOutput {
		const grafcets = Object.entries(preCompiledProject.programs).flatMap(
			([programId, program]) =>
				program && isPreCompiledGrafcet(program)
					? [[programId, program] as const]
					: [],
		);

		const routinesById: Record<string, PLCRoutine> = {};
		const scanRoutines: PLCRoutine[] = [];
		const timers: TimerNode[] = [];

		for (const [programId, grafcet] of grafcets) {
			const compiled = GrafcetCompiler.compile(grafcet);
			timers.push(...compiled.timers);
			const routine = PLCRoutine.fromNodes(compiled.nodes);
			routinesById[programId] = routine;
			scanRoutines.push(routine);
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
						: ExpressionsBuilder.buildChainedLogicalExpressionNode("OR", stepNodes),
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
