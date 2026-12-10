import ProjectAnalyserIssue, {
	ProjectAnalyserIssueSource,
} from "@/project-analyser/project.analyser.issue";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import StepReferralHelper from "@/schemas/grafcet/helpers/step-referral.helper";
import { StepReferralKind } from "@/schemas/grafcet/step-referral.schema";
import Program from "@/schemas/program/program.schema";

/**
 * Checks the step number a referral points to (or comes from): it must be filled (unless
 * `allowEmptyContent`) and be a positive integer.
 */
export function validateStepReferralNumber(
	value: number | "" | null | undefined,
	source: ProjectAnalyserIssueSource,
	allowEmptyContent: boolean,
): ProjectAnalyserIssue[] {
	if (value === "" || value === null || value === undefined) {
		return allowEmptyContent
			? []
			: [
					new ProjectAnalyserIssue(
						"error",
						"STEP_REFERRAL_NUMBER_EMPTY",
						source,
					),
				];
	}
	if (!Number.isInteger(value) || value < 0) {
		return [
			new ProjectAnalyserIssue(
				"error",
				"STEP_REFERRAL_NUMBER_NOT_POSITIVE_INTEGER",
				source,
			),
		];
	}
	return [];
}

export function checkReferredStepExists(
	kind: StepReferralKind,
	stepNumber: number | "" | null | undefined,
	grafcet: Grafcet,
	programs: Record<string, Program>,
	source: ProjectAnalyserIssueSource,
): ProjectAnalyserIssue[] {
	if (StepReferralHelper.resolve(kind, stepNumber, grafcet, programs))
		return [];
	return [
		new ProjectAnalyserIssue(
			"error",
			"STEP_REFERRAL_REFERENCED_STEP_NOT_FOUND",
			source,
			{ stepNumber: StepReferralHelper.formatLabel(kind, stepNumber) },
		),
	];
}
