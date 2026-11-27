import IdentifiersBuilder from "@/expression-language/ast/builders/identifiers.builder";
import PLCVariable from "@/simulator/core/plc/plc-variable";
import { PreCompiledGrafcet } from "@/project-pre-compiler/pre-compilers/grafcet/grafcet.pre-compiler";

/**
 * Completes a hand-built pre-compiled grafcet with one fired variable per transition that has
 * both upstream and downstream steps, as the grafcet pre-compiler does.
 */
export default function withFiredVariables(
	grafcet: Omit<
		PreCompiledGrafcet,
		| "firedVariables"
		| "initializationNetworks"
		| "macroSteps"
		| "macroExpansion"
	>,
): PreCompiledGrafcet {
	const firedVariables: PreCompiledGrafcet["firedVariables"] = new Map();
	for (const [id, t] of grafcet.transitions) {
		if (
			t.predecessorStepsMnemonics.length === 0 ||
			t.successorStepsMnemonics.length === 0
		)
			continue;
		firedVariables.set(id, {
			variable: new PLCVariable(
				`fired-${id}`,
				`_fired_${id}`,
				"memory",
				"boolean",
			),
			node: IdentifiersBuilder.buildIdentifierNode(`_fired_${id}`),
		});
	}
	// The hand-built grafcet is taken as a single network.
	const stepIds = [...grafcet.steps.keys()];
	const initialStepIds = stepIds.filter((id) => grafcet.steps.get(id)!.initial);
	const initializationNetworks =
		initialStepIds.length > 0
			? [{ stepIds, initialStepIds, macroActivityNodes: [] }]
			: [];
	return {
		...grafcet,
		macroSteps: new Map(),
		macroExpansion: null,
		initializationNetworks,
		firedVariables,
	};
}

export function firedVariablesOf(grafcet: PreCompiledGrafcet): PLCVariable[] {
	return Array.from(grafcet.firedVariables.values(), (f) => f.variable);
}
