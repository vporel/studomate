import ProjectAnalyserIssue, {
	ProjectAnalyserIssueSource,
} from "@/project-analyser/project.analyser.issue";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import StepHelper from "@/schemas/grafcet/helpers/step.helper";
import { STEP_HANDLE_SOURCE_SUCCESSOR } from "@/schemas/grafcet/step.schema";

/** Link rules shared by the steps and the macro-steps. */
export default function analyseStepLinks(
	elementId: string,
	grafcet: Grafcet,
	source: ProjectAnalyserIssueSource,
	{
		requiresPredecessor,
		requiresSuccessor,
	}: { requiresPredecessor: boolean; requiresSuccessor: boolean },
): ProjectAnalyserIssue[] {
	const issues: ProjectAnalyserIssue[] = [];

	if (requiresPredecessor && !StepHelper.hasPredecessor(elementId, grafcet)) {
		issues.push(
			new ProjectAnalyserIssue("error", "STEP_NO_PREDECESSOR", source),
		);
	}

	if (requiresSuccessor && !StepHelper.hasSuccessor(elementId, grafcet)) {
		issues.push(new ProjectAnalyserIssue("error", "STEP_NO_SUCCESSOR", source));
	}

	// The "successor" handle of a step takes a single connection (an editor constraint): a
	// choice between sequences goes through an "OR divergence" element. Several transitions
	// plugged straight into the step escape that constraint when the grafcet is built by a
	// script or imported.
	if (
		grafcet.getConnectionsByElementIdAndHandle(
			elementId,
			STEP_HANDLE_SOURCE_SUCCESSOR,
		).length > 1
	) {
		issues.push(
			new ProjectAnalyserIssue("error", "STEP_MULTIPLE_SUCCESSORS", source),
		);
	}

	return issues;
}
