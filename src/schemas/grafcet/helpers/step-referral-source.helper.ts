import type Program from "@/schemas/program/program.schema";
import Grafcet from "../grafcet.schema";
import type MacroStep from "../macro-step.schema";
import StepReferralSource, {
	STEP_REFERRAL_SOURCE_HANDLE_TARGET_PREDECESSOR,
	StepReferralSourceHandleTargetPredecessorType,
} from "../step-referral-source.schema";
import Step from "../step.schema";
import Transition, {
	TRANSITION_HANDLE_TARGET_PREDECESSOR,
} from "../transition.schema";
import { JUNCTION_HANDLE_PIVOT } from "../junction.schema";
import JunctionOrEndHelper from "./junction-or-end.helper";
import StepReferralHelper from "./step-referral.helper";
import TransitionHelper from "./transition.helper";

export default class StepReferralSourceHelper {
	/**
	 * Returns the step or macro-step of the grafcet the referral leads to, or undefined when the
	 * referral does not exist or designates nothing in the grafcet.
	 */
	static getReferredStep(
		stepReferralSourceId: string,
		grafcet: Grafcet,
		programs: Record<string, Program>,
	): Step | MacroStep | undefined {
		const referralSource = grafcet.getElementByIdAndType<StepReferralSource>(
			stepReferralSourceId,
			"step-referral-source",
		);
		return referralSource
			? StepReferralHelper.resolve(
					referralSource.data.targetKind,
					referralSource.data.targetStepNumber,
					grafcet,
					programs,
				)
			: undefined;
	}

	/**
	 * Checks if the step referral source has a predecessor (no orphan step referral source)
	 */
	static hasPredecessor(
		stepReferralSourceId: string,
		grafcet: Grafcet,
	): boolean {
		const connectionsToStepReferralSource =
			grafcet.getConnectionsByElementIdAndHandle(
				stepReferralSourceId,
				STEP_REFERRAL_SOURCE_HANDLE_TARGET_PREDECESSOR,
			);
		return connectionsToStepReferralSource.length > 0;
	}

	/**
	 * Returns the step that is before the step referral source, if it exists
	 * The step should be linked to the step referral source through a transition, possibly
	 * followed by an AND divergence
	 * Returns null if for example an OR convergence is between the transition and the step referral
	 * source, because in this case we can't determine which step is before the step referral source
	 */
	static getDirectUniquePredecessorStep(
		stepReferralSourceId: string,
		grafcet: Grafcet,
	): Step | MacroStep | null {
		const connectionsToStepReferralSource =
			grafcet.getConnectionsByElementIdAndHandle(
				stepReferralSourceId,
				STEP_REFERRAL_SOURCE_HANDLE_TARGET_PREDECESSOR,
			);
		if (connectionsToStepReferralSource.length !== 1) return null;
		const { source } = connectionsToStepReferralSource[0];
		const transitionId =
			source.type === "junction-and-start"
				? StepReferralSourceHelper.getDivergenceTransitionId(source.id, grafcet)
				: source.id;
		if (!transitionId) return null;
		const predecessorTransition = grafcet.getElementByIdAndType<Transition>(
			transitionId,
			"transition",
		);
		if (!predecessorTransition) return null;
		const connectionsToTransition = grafcet.getConnectionsByElementIdAndHandle(
			predecessorTransition.id,
			TRANSITION_HANDLE_TARGET_PREDECESSOR,
		);
		if (connectionsToTransition.length !== 1) return null;
		const connectionToTransition = connectionsToTransition[0];
		const predecessorStep = grafcet.getStepOrMacroStep(
			connectionToTransition.source.id,
		);
		return predecessorStep || null;
	}

	/** The transition feeding an AND divergence through its pivot. */
	private static getDivergenceTransitionId(
		junctionAndStartId: string,
		grafcet: Grafcet,
	): string | undefined {
		return grafcet.getConnectionsByElementIdAndHandle(
			junctionAndStartId,
			JUNCTION_HANDLE_PIVOT,
		)[0]?.source.id;
	}

	static getPredecessorSteps(
		stepReferralSourceId: string,
		grafcet: Grafcet,
	): (Step | MacroStep)[] {
		const connectionsToStepReferralSource =
			grafcet.getConnectionsByElementIdAndHandle(
				stepReferralSourceId,
				STEP_REFERRAL_SOURCE_HANDLE_TARGET_PREDECESSOR,
			);
		const predecessorSteps: (Step | MacroStep)[] = [];
		for (const connection of connectionsToStepReferralSource) {
			switch (
				connection.source.type as StepReferralSourceHandleTargetPredecessorType
			) {
				case "transition": {
					const transitionId = connection.source.id;
					const steps = TransitionHelper.getPredecessorSteps(
						transitionId,
						grafcet,
					);
					predecessorSteps.push(...steps);
					break;
				}
				case "junction-or-end": {
					const junctionOrEndId = connection.source.id;
					const transitions = JunctionOrEndHelper.getPredecessorTransitions(
						junctionOrEndId,
						grafcet,
					);
					for (const transition of transitions) {
						const steps = TransitionHelper.getPredecessorSteps(
							transition.id,
							grafcet,
						);
						predecessorSteps.push(...steps);
					}

					break;
				}
				case "junction-and-start": {
					const transitionId =
						StepReferralSourceHelper.getDivergenceTransitionId(
							connection.source.id,
							grafcet,
						);
					if (transitionId)
						predecessorSteps.push(
							...TransitionHelper.getPredecessorSteps(transitionId, grafcet),
						);
					break;
				}
				default:
					throw new Error(
						`Unexpected source type ${connection.source.type} on handle ${STEP_REFERRAL_SOURCE_HANDLE_TARGET_PREDECESSOR} of step referral source ${stepReferralSourceId}`,
					);
			}
		}
		return predecessorSteps;
	}
}
