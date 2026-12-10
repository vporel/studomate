import ControlsBuilder from "@/expression-language/ast/builders/controls.builder";
import ExpressionsBuilder from "@/expression-language/ast/builders/expressions.builder";
import IdentifiersBuilder from "@/expression-language/ast/builders/identifiers.builder";
import LiteralsBuilder from "@/expression-language/ast/builders/literals.builder";
import StatementsBuilder from "@/expression-language/ast/builders/statements.builder";
import { TimerNode } from "@/expression-language/ast/nodes/blocks";
import { PreCompiledGrafcet } from "@/project-pre-compiler/pre-compilers/grafcet/grafcet.pre-compiler";
import { ASTNode } from "@/expression-language/ast/nodes/ast-node";
import { SYSTEM_FIRST_SCAN } from "@/schemas/variable/system-variables";
import ActionCompiler from "./action.compiler";
import TransitionCompiler, { StepNodes } from "./transition.compiler";

export type CompiledGrafcet = {
	nodes: ASTNode[];
	timers: TimerNode[];
};

export default class GrafcetCompiler {
	static compile(preCompiledGrafcet: PreCompiledGrafcet): CompiledGrafcet {
		return GrafcetCompiler.compileFamily([preCompiledGrafcet]);
	}

	/**
	 * Compiles together grafcets that write each other's steps: a grafcet and the expansions its
	 * macro-steps lead to, nested ones included. Each phase runs for all of them before the next
	 * one, so that a macro-step evolves like the steps of a single grafcet.
	 */
	static compileFamily(members: PreCompiledGrafcet[]): CompiledGrafcet {
		const stepsByMnemonic = new Map<string, StepNodes>(
			members.flatMap((member) =>
				Array.from(member.steps, ([stepId, step]) => [
					step.node.value,
					{ node: step.node, memo: member.stepsMemos.get(stepId)!.node },
				]),
			),
		);

		const compiledTransitions = members.flatMap((member) =>
			Array.from(member.transitions, ([transitionId, preCompiledTransition]) =>
				TransitionCompiler.compile(
					transitionId,
					preCompiledTransition,
					member,
					stepsByMnemonic,
				),
			),
		);
		const preCompiledTransitions = members.flatMap((member) =>
			Array.from(member.transitions.values()),
		);
		const timers = preCompiledTransitions.flatMap((t) => t.timers);

		const nodes: ASTNode[] = [
			//Évalue chaque tempo une seule fois par cycle, avant toute logique de transition :
			//les conditions compilées ne lisent ensuite que les variables de sortie des tempos
			//(voir `TransitionCompiler` et `PreCompiledTransition.pureNode`), ce qui garantit une
			//avance unique même quand une réceptivité sert d'exclusion de priorité à une autre.
			...timers,
			//Edges come next, as their operand may read a timer output. Each pulse is computed
			//once per cycle, whether the transition's upstream steps are active or not, and every
			//later read of the receptivity only sees the pulse variable.
			...preCompiledTransitions.flatMap((t) => t.edges),
			//Every firing condition is evaluated before any step changes. All deactivations then
			//precede all activations: the outcome of a step that one transition deactivates and
			//another activates in the same cycle (activation wins) does not depend on the order
			//of the transitions.
			...compiledTransitions.flatMap((t) => (t.fired ? [t.fired] : [])),
			...compiledTransitions.flatMap((t) => t.deactivation),
			...compiledTransitions.flatMap((t) => t.activation),
			//Compile actions
			...members.flatMap((member) => GrafcetCompiler.compileActions(member)),
		];

		return { nodes, timers };
	}

	private static compileActions(
		preCompiledGrafcet: PreCompiledGrafcet,
	): ASTNode[] {
		const stepMemosNodes = new Map(
			Array.from(preCompiledGrafcet.stepsMemos.entries()).map(
				([stepId, { node }]) => [stepId, node],
			),
		);
		return Array.from(preCompiledGrafcet.actions.entries())
			.filter(([, preCompiledAction]) => !!preCompiledAction) //Filter out TEXT actions, or actions with no expression
			.flatMap(([actionId, preCompiledAction]) =>
				ActionCompiler.compile(
					actionId,
					preCompiledAction!,
					preCompiledGrafcet,
					stepMemosNodes,
				),
			);
	}

	/**
	 * Initialization instructions: for each network, activates its initial steps when no step of
	 * the network is active. The condition covers all the steps of the network, initial ones
	 * included: a situation reduced to some of the initial steps does not reactivate the others.
	 * A macro-step of the network counts as active as long as its XM variable is true. The
	 * initial steps of a macro expansion are activated on the first scan only.
	 * `GrafcetsCompiler` puts them in a routine scanned **after** the step memo routine, so that
	 * the rising edge of an initial step can still be detected on the next cycle (on the first
	 * cycle, the memo must capture the value from *before* this activation).
	 */
	static buildInitializationNodes(
		preCompiledGrafcet: PreCompiledGrafcet,
	): ASTNode[] {
		const { steps, initializationNetworks, macroExpansion } =
			preCompiledGrafcet;
		const activate = (stepIds: string[]) =>
			stepIds.map((id) =>
				StatementsBuilder.buildAssignStatementNode(
					steps.get(id)!.node,
					LiteralsBuilder.buildBooleanNode(true),
				),
			);

		if (macroExpansion) {
			const initialStepIds = initializationNetworks.flatMap(
				(network) => network.initialStepIds,
			);
			return initialStepIds.length === 0
				? []
				: [
						ControlsBuilder.buildIfControlNode(
							IdentifiersBuilder.buildIdentifierNode(SYSTEM_FIRST_SCAN.name),
							activate(initialStepIds),
							null,
						),
					];
		}

		if (initializationNetworks.length === 0)
			throw new Error("Grafcet must have at least one initial step.");
		return initializationNetworks.map(
			({ stepIds, initialStepIds, macroActivityNodes }) => {
				const inactiveNodes = [
					...stepIds.map((id) => steps.get(id)!.node),
					...macroActivityNodes,
				].map((node) =>
					ExpressionsBuilder.buildUnaryExpressionNode("NOT", node),
				);
				return ControlsBuilder.buildIfControlNode(
					inactiveNodes.length === 1
						? inactiveNodes[0]
						: ExpressionsBuilder.buildChainedLogicalExpressionNode(
								"AND",
								inactiveNodes,
							),
					activate(initialStepIds),
					null,
				);
			},
		);
	}
}
