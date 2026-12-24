import type Program from "@/schemas/program/program.schema";
import Grafcet from "../grafcet.schema";
import type MacroStep from "../macro-step.schema";
import Step from "../step.schema";
import StepReferralSourceHelper from "./step-referral-source.helper";

export default class JunctionAndStartHelper {
	/**
	 * Returns the steps that the junction and start fans out to (AND divergence successors).
	 * Each branch handle of the junction connects to one step, or to a step referral source
	 * designating it.
	 */
	static getSuccessorSteps(
		junctionAndStartId: string,
		grafcet: Grafcet,
		programs: Record<string, Program>,
	): (Step | MacroStep)[] {
		const junctionAndStart = grafcet.junctionsAndStarts[junctionAndStartId];
		if (!junctionAndStart) return [];
		const steps: (Step | MacroStep)[] = [];
		for (const branchId of junctionAndStart.data.branchesOrder) {
			const conns = grafcet.getConnectionsByElementIdAndHandle(
				junctionAndStartId,
				branchId,
			);
			if (conns.length === 0) continue;
			const { type, id } = conns[0].target;
			if (
				type !== "step" &&
				type !== "macro-step" &&
				type !== "step-referral-source"
			) {
				throw new Error(
					"Branch handles of a junction and start node should be connected to steps or step referrals. " +
						`Found a connection to a ${type} (id: ${id}).`,
				);
			}
			const step =
				type === "step-referral-source"
					? StepReferralSourceHelper.getReferredStep(id, grafcet, programs)
					: grafcet.getStepOrMacroStep(id);
			if (step) steps.push(step);
		}
		return steps;
	}
}
