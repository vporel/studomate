import ControlsBuilder from "@/expression-language/ast/builders/controls.builder";
import ExpressionsBuilder from "@/expression-language/ast/builders/expressions.builder";
import LiteralsBuilder from "@/expression-language/ast/builders/literals.builder";
import StatementsBuilder from "@/expression-language/ast/builders/statements.builder";
import { TimerNode } from "@/expression-language/ast/nodes/blocks";
import { PreCompiledGrafcet } from "@/project-pre-compiler/pre-compilers/grafcet/grafcet.pre-compiler";
import { ASTNode } from "@/expression-language/ast/nodes/ast-node";
import ActionCompiler from "./action.compiler";
import TransitionCompiler from "./transition.compiler";

export type CompiledGrafcet = {
	nodes: ASTNode[];
	timers: TimerNode[];
};

export default class GrafcetCompiler {
	static compile(preCompiledGrafcet: PreCompiledGrafcet): CompiledGrafcet {
		const stepMemosNodes = new Map(
			Array.from(preCompiledGrafcet.stepsMemos.entries()).map(
				([stepId, { node }]) => [stepId, node],
			),
		);

		const compiledTransitions = Array.from(
			preCompiledGrafcet.transitions.entries(),
		).map(([transitionId, preCompiledTransition]) =>
			TransitionCompiler.compile(
				transitionId,
				preCompiledTransition,
				preCompiledGrafcet,
				stepMemosNodes,
			),
		);

		const nodes: ASTNode[] = [
			//Évalue chaque tempo une seule fois par cycle, avant toute logique de transition :
			//les conditions compilées ne lisent ensuite que les variables de sortie des tempos
			//(voir `TransitionCompiler` et `PreCompiledTransition.pureNode`), ce qui garantit une
			//avance unique même quand une réceptivité sert d'exclusion de priorité à une autre.
			...Array.from(preCompiledGrafcet.transitions.values()).flatMap(
				(preCompiledTransition) => preCompiledTransition.timers,
			),
			//Edges come next, as their operand may read a timer output. Each pulse is computed
			//once per cycle, whether the transition's upstream steps are active or not, and every
			//later read of the receptivity only sees the pulse variable.
			...Array.from(preCompiledGrafcet.transitions.values()).flatMap(
				(preCompiledTransition) => preCompiledTransition.edges,
			),
			//Every firing condition is evaluated before any step changes. All deactivations then
			//precede all activations: the outcome of a step that one transition deactivates and
			//another activates in the same cycle (activation wins) does not depend on the order
			//of the transitions.
			...compiledTransitions.flatMap((t) => (t.fired ? [t.fired] : [])),
			...compiledTransitions.flatMap((t) => t.deactivation),
			...compiledTransitions.flatMap((t) => t.activation),
			//Compile actions
			...Array.from(preCompiledGrafcet.actions.entries())
				.filter(([, preCompiledAction]) => !!preCompiledAction) //Filter out TEXT actions, or actions with no expression
				.flatMap(([actionId, preCompiledAction]) =>
					ActionCompiler.compile(
						actionId,
						preCompiledAction!,
						preCompiledGrafcet,
						stepMemosNodes,
					),
				),
		];

		return {
			nodes,
			timers: Array.from(preCompiledGrafcet.transitions.values()).flatMap(
				(t) => t.timers,
			),
		};
	}

	/**
	 * Instructions d'amorçage : pour chaque réseau, active ses étapes initiales si aucune étape du
	 * réseau n'est active. La condition porte sur toutes les étapes du réseau, initiales
	 * comprises : une situation réduite à une partie des étapes initiales ne réactive pas les
	 * autres. `GrafcetsCompiler` les range dans une routine exécutée **après** la routine
	 * d'assignation des mémos d'étape, pour que le front montant d'une étape initiale reste
	 * détectable au cycle suivant (le mémo doit capturer la valeur *avant* cette activation au
	 * premier cycle).
	 */
	static buildInitializationNodes(
		preCompiledGrafcet: PreCompiledGrafcet,
	): ASTNode[] {
		const { steps, initializationNetworks } = preCompiledGrafcet;
		if (initializationNetworks.length === 0)
			throw new Error("Grafcet must have at least one initial step.");
		return initializationNetworks.map(({ stepIds, initialStepIds }) => {
			const inactiveNodes = stepIds.map((id) =>
				ExpressionsBuilder.buildUnaryExpressionNode("NOT", steps.get(id)!.node),
			);
			return ControlsBuilder.buildIfControlNode(
				inactiveNodes.length === 1
					? inactiveNodes[0]
					: ExpressionsBuilder.buildChainedLogicalExpressionNode(
							"AND",
							inactiveNodes,
						),
				initialStepIds.map((id) =>
					StatementsBuilder.buildAssignStatementNode(
						steps.get(id)!.node,
						LiteralsBuilder.buildBooleanNode(true),
					),
				),
				null,
			);
		});
	}
}
