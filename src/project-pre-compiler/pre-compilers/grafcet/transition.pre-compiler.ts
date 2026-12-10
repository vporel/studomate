import MemoVariableGenerator from "@/project-pre-compiler/memo-variable.generator";
import BlocksBuilder from "@/expression-language/ast/builders/blocks.builder";
import IdentifiersBuilder from "@/expression-language/ast/builders/identifiers.builder";
import LiteralsBuilder from "@/expression-language/ast/builders/literals.builder";
import {
	TimerNode,
	TimerStringDeclarationNode,
} from "@/expression-language/ast/nodes/blocks";
import ExpressionsBuilder from "@/expression-language/ast/builders/expressions.builder";
import StatementsBuilder from "@/expression-language/ast/builders/statements.builder";
import { EdgeExpressionNode } from "@/expression-language/ast/nodes/expressions";
import { SYSTEM_FIRST_SCAN } from "@/schemas/variable/system-variables";
import FinderVisitor from "@/expression-language/ast/visitors/finder.visitor";
import ReplacerVisitor, {
	ReplacerVisitorReplacement,
} from "@/expression-language/ast/visitors/replacer.visitor";
import PLCVariable from "@/simulator/core/plc/plc-variable";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import JunctionOrStartHelper from "@/schemas/grafcet/helpers/junction-or-start.helper";
import TransitionHelper from "@/schemas/grafcet/helpers/transition.helper";
import Transition from "@/schemas/grafcet/transition.schema";
import Step, { StepMacroRole } from "@/schemas/grafcet/step.schema";
import MacroStep from "@/schemas/grafcet/macro-step.schema";
import StepHelper from "@/schemas/grafcet/helpers/step.helper";
import MacroStepHelper from "@/schemas/grafcet/helpers/macro-step.helper";
import Program from "@/schemas/program/program.schema";
import { ASTNode } from "@/expression-language/ast/nodes/ast-node";
import SimplifierVisitor from "@/expression-language/interpreter/simplifier/simplifier.visitor";
import { Dialect } from "@/expression-language/dialect.enum";
import { parseExpressionCached } from "@/expression-language/parse-expression-cached";
import { formatDurationMs } from "@/expression-language/literals/time";

/**
 * A timer's elapsed-time variable, paired with its display label: the timer name as typed by the
 * user (`t1` in `t1/X1/5s`), or its formatted duration for a timer without a name (`5s` in `5s/X1`).
 */
export type TimerElapsedVariableRef = {
	label: string;
	variableId: string;
};

export type PreCompiledTransition = {
	node: ASTNode;
	/**
	 * `node` où chaque `TimerNode` est remplacé par une lecture de sa variable de sortie —
	 * expression pure, sans effet de bord sur l'environnement. Les `TimerNode` bruts sont
	 * évalués une seule fois par cycle en tête de routine (voir `GrafcetCompiler`) ; toute
	 * lecture de la réceptivité (condition d'activation, exclusion de priorité d'une
	 * divergence OU, observation d'affichage) passe par `pureNode`. Identique à `node` en
	 * l'absence de tempo.
	 */
	pureNode: ASTNode;
	timers: TimerNode[];
	timerElapsedVariables: TimerElapsedVariableRef[];
	/**
	 * Pulse and memory assignments of the receptivity's edges, to run in this order once per
	 * cycle, after `timers` and before any read of the receptivity: `node` and `pureNode` only
	 * read the pulse variables.
	 */
	edges: ASTNode[];
	/**
	 * Activity variables of the steps that must be active (checked via memos) for this
	 * transition to fire, and that are deactivated when it does. A macro-step upstream stands for
	 * the exit step of its expansion, which belongs to another grafcet.
	 */
	predecessorStepsMnemonics: string[];
	/**
	 * Activity variables of the steps that are activated when this transition fires. A
	 * macro-step downstream stands for the entry step of its expansion.
	 */
	successorStepsMnemonics: string[];
	/**
	 * Ids of higher-priority transitions in the same OR divergence.
	 * This transition can only fire if none of these transitions are simultaneously true
	 * (mutual exclusion by branch order, leftmost has priority).
	 */
	orPriorityExclusionTransitionIds: string[];
};

export default class TransitionPreCompiler {
	static preCompile(
		transition: Transition,
		grafcet: Grafcet,
		variables: PLCVariable[],
		dialect: Dialect,
		programs: Record<string, Program>,
	): PreCompiledTransition {
		const { ast: parsed } = parseExpressionCached(
			transition.getFullExpression(),
			dialect,
		);
		//The semantic analysis should have already been done in the analyser, so we can skip it here and directly simplify the AST
		let node = new SimplifierVisitor().visit(parsed);
		const timersDeclarations = new FinderVisitor<TimerStringDeclarationNode>(
			"TIMER_STRING_DECLARATION",
		).visit(node);
		const { timers, timerElapsedVariables } =
			this.preCompileTimersFromDeclarations(timersDeclarations, variables);
		const replacements: ReplacerVisitorReplacement[] = timersDeclarations.map(
			(decl, index) => ({
				predicate: (n) => n.id === decl.id,
				replacement: timers[index],
			}),
		);
		const replacer = new ReplacerVisitor(replacements);
		node = replacer.visit(node);

		let pureNode =
			timers.length > 0
				? new ReplacerVisitor(
						timers.map((timer) => ({
							predicate: (n: ASTNode) => n.id === timer.id,
							replacement: timer.output,
						})),
					).visit(node)
				: node;

		//Searched in `pureNode`, so that a timer inside an operand is read through its output.
		//Edges are never nested (see `SemanticAnalyserVisitor`).
		const { edges, edgeReplacements } = this.preCompileEdges(
			new FinderVisitor<EdgeExpressionNode>("EDGE_EXPRESSION").visit(pureNode),
			variables,
		);
		if (edges.length > 0) {
			const edgeReplacer = new ReplacerVisitor(edgeReplacements);
			node = edgeReplacer.visit(node);
			pureNode = edgeReplacer.visit(pureNode);
		}

		const predecessorStepsMnemonics = TransitionHelper.getPredecessorSteps(
			transition.id,
			grafcet,
		).map((s) => this.getStepMnemonic(s, "exit", grafcet, programs));
		const successorStepsMnemonics = TransitionHelper.getSuccessorSteps(
			transition.id,
			grafcet,
			programs,
		).map((s) => this.getStepMnemonic(s, "entry", grafcet, programs));
		const orPriorityExclusionTransitionIds = this.computeOrPriorityExclusions(
			transition.id,
			grafcet,
		);

		return {
			node,
			pureNode,
			timers,
			timerElapsedVariables,
			edges,
			predecessorStepsMnemonics,
			successorStepsMnemonics,
			orPriorityExclusionTransitionIds,
		};
	}

	/**
	 * @param macroSide The step of the expansion a macro-step stands for, on this side of the
	 * transition.
	 */
	private static getStepMnemonic(
		element: Step | MacroStep,
		macroSide: StepMacroRole,
		grafcet: Grafcet,
		programs: Record<string, Program>,
	): string {
		let owner = grafcet;
		let step: Step | undefined;
		if (element.type === "macro-step") {
			const expansion = MacroStepHelper.getExpansion(element.data, programs);
			if (expansion) {
				owner = expansion;
				step =
					macroSide === "entry"
						? expansion.getEntryStep()
						: expansion.getExitStep();
			}
		} else {
			step = element;
		}
		const mnemonic = step && StepHelper.getVariableMnemonic(step, owner);
		if (!mnemonic)
			throw new Error(`No step variable found for the element ${element.id}`);
		return mnemonic;
	}

	/**
	 * For OR divergences, finds the higher-priority transition ids for the given transition.
	 * Uses the branch order from JunctionOrStart: leftmost branch (index 0) has highest priority.
	 * A transition at index i must NOT fire if any transition at index < i is simultaneously true.
	 */
	private static computeOrPriorityExclusions(
		transitionId: string,
		grafcet: Grafcet,
	): string[] {
		const exclusions: string[] = [];
		for (const junctionOrStart of Object.values(grafcet.junctionsOrStarts)) {
			const orderedTransitions =
				JunctionOrStartHelper.getSuccessorTransitionsByBranchOrder(
					junctionOrStart.id,
					grafcet,
				);
			const transitionIndex = orderedTransitions.findIndex(
				(t) => t?.id === transitionId,
			);
			if (transitionIndex <= 0) continue; // not in this divergence, or already first (no exclusions)
			const priorIds = orderedTransitions
				.slice(0, transitionIndex)
				.filter((t) => t !== null)
				.map((t) => t!.id);
			exclusions.push(...priorIds);
		}
		return exclusions;
	}

	private static preCompileTimersFromDeclarations(
		declarations: TimerStringDeclarationNode[],
		variables: PLCVariable[],
	): { timers: TimerNode[]; timerElapsedVariables: TimerElapsedVariableRef[] } {
		const timers: TimerNode[] = [];
		const timerElapsedVariables: TimerElapsedVariableRef[] = [];
		const takenVariablesNames = new Set(variables.map((v) => v.getName()));
		for (const decl of declarations) {
			const lastInputVariable = MemoVariableGenerator.generate(
				"boolean",
				takenVariablesNames,
			);
			takenVariablesNames.add(lastInputVariable.getName());
			const elapsedTimeVariable = MemoVariableGenerator.generate(
				"number",
				takenVariablesNames,
			);
			takenVariablesNames.add(elapsedTimeVariable.getName());
			timerElapsedVariables.push({
				label: decl.name ?? formatDurationMs(decl.presetTime),
				variableId: elapsedTimeVariable.getId(),
			});
			const outputVariable = MemoVariableGenerator.generate(
				"boolean",
				takenVariablesNames,
			);
			takenVariablesNames.add(outputVariable.getName());
			variables.push(lastInputVariable, elapsedTimeVariable, outputVariable);
			timers.push(
				BlocksBuilder.buildTimerNode(
					"TON",
					decl.input,
					IdentifiersBuilder.buildIdentifierNode(lastInputVariable.getName()),
					LiteralsBuilder.buildNumberNode(decl.presetTime),
					IdentifiersBuilder.buildIdentifierNode(elapsedTimeVariable.getName()),
					IdentifiersBuilder.buildIdentifierNode(outputVariable.getName()),
				),
			);
		}
		return { timers, timerElapsedVariables };
	}

	/**
	 * `pulse := op AND NOT memo AND NOT _SYS_FIRST_SCAN` (rising, mirrored when falling), then
	 * `memo := op`. The memory is written from the first cycle on, but the pulse is held false
	 * during it: a variable already true at start-up gives no edge.
	 */
	private static preCompileEdges(
		declarations: EdgeExpressionNode[],
		variables: PLCVariable[],
	): { edges: ASTNode[]; edgeReplacements: ReplacerVisitorReplacement[] } {
		const edges: ASTNode[] = [];
		const edgeReplacements: ReplacerVisitorReplacement[] = [];
		const takenVariablesNames = new Set(variables.map((v) => v.getName()));
		const createMemo = () => {
			const variable = MemoVariableGenerator.generate(
				"boolean",
				takenVariablesNames,
			);
			takenVariablesNames.add(variable.getName());
			variables.push(variable);
			return IdentifiersBuilder.buildIdentifierNode(variable.getName());
		};
		const not = (expr: ASTNode) =>
			ExpressionsBuilder.buildUnaryExpressionNode("NOT", expr);

		for (const { id, edge, expr } of declarations) {
			const pulse = createMemo();
			const memory = createMemo();
			const isRising = edge === "rising";
			edges.push(
				StatementsBuilder.buildAssignStatementNode(
					pulse,
					ExpressionsBuilder.buildChainedLogicalExpressionNode("AND", [
						isRising ? expr : not(expr),
						isRising ? not(memory) : memory,
						not(IdentifiersBuilder.buildIdentifierNode(SYSTEM_FIRST_SCAN.name)),
					]),
				),
				StatementsBuilder.buildAssignStatementNode(memory, expr),
			);
			edgeReplacements.push({
				predicate: (n) => n.id === id,
				replacement: pulse,
			});
		}
		return { edges, edgeReplacements };
	}
}
