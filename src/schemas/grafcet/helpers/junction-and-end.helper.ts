import Grafcet from "../grafcet.schema";
import type MacroStep from "../macro-step.schema";
import Step from "../step.schema";

export default class JunctionAndEndHelper {
	/**
	 * Returns the steps that lead to the junction and end node
	 */
	static getPredecessorSteps(
		junctionId: string,
		grafcet: Grafcet,
	): (Step | MacroStep)[] {
		const connections = grafcet.getConnectionsByElementIdAndHandleType(
			junctionId,
			"target",
		);
		const steps: (Step | MacroStep)[] = [];
		for (const connection of connections) {
			if (
				connection.source.type === "step" ||
				connection.source.type === "macro-step"
			) {
				const step = grafcet.getStepOrMacroStep(connection.source.id);
				if (step) steps.push(step);
			} else {
				throw new Error(
					`A junction or end node should only have steps as predecessors. Found a ${connection.source.type}`,
				);
			}
		}
		return steps;
	}
}
