import StepHelper from "@/schemas/grafcet/helpers/step.helper";
import { Environment } from "@/simulator/interpreter/environment/environment";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import Step from "@/schemas/grafcet/step.schema";
import ProjectAnalyserIssue from "@/project-analyser/project.analyser.issue";
import GrafcetElementAnalyser, {
	ElementAnalyseIsolatedOptions,
} from "./element.analyser";
import analyseStepLinks from "./step-links.analyser";

export default class StepAnalyser extends GrafcetElementAnalyser<Step> {
	/**
	 * Rules that apply to the step's own data, independently of the grafcet.
	 */
	analyseIsolated(
		step: Step,
		{ allowEmptyContent = false }: ElementAnalyseIsolatedOptions,
	): ProjectAnalyserIssue[] {
		const issues: ProjectAnalyserIssue[] = [];
		const source = { sourceType: "grafcet-step" as const, sourceId: step.id };

		//Their number derives from the macro of their expansion
		if (StepHelper.isEntryOrExit(step.data)) return issues;

		if (!StepHelper.hasNumber(step.data)) {
			if (!allowEmptyContent) {
				issues.push(
					new ProjectAnalyserIssue("error", "STEP_NUMBER_MISSING", source),
				);
			}
			return issues;
		}
		if (StepHelper.getValidNumber(step.data) === null) {
			issues.push(
				new ProjectAnalyserIssue(
					"error",
					"STEP_NUMBER_NOT_POSITIVE_INTEGER",
					source,
				),
			);
		}

		return issues;
	}

	/**
	 * Rules that require knowledge of the full grafcet.
	 */
	analyseInContext(
		step: Step,
		grafcet: Grafcet,
		_environment: Environment,
	): ProjectAnalyserIssue[] {
		const issues: ProjectAnalyserIssue[] = [];
		const source = { sourceType: "grafcet-step" as const, sourceId: step.id };

		// Step number must be unique within the grafcet
		const sameNumber = Object.values(grafcet.steps).filter(
			(s) =>
				s.id !== step.id &&
				StepHelper.hasNumber(s.data) &&
				s.data.number === step.data.number,
		);
		if (sameNumber.length > 0) {
			issues.push(
				new ProjectAnalyserIssue("error", "STEP_NUMBER_DUPLICATE", source, {
					stepNumber: step.data.number as number,
				}),
			);
		}

		const macroRole = grafcet.isMacroExpansion()
			? step.data.macroRole
			: undefined;
		if (step.data.macroRole && !macroRole && !StepHelper.hasNumber(step.data)) {
			issues.push(
				new ProjectAnalyserIssue("error", "STEP_NUMBER_MISSING", source),
			);
		}

		//An initial step can be activated without a predecessor, and so can the entry step of an
		//expansion, by the transitions upstream of its macro-step. The exit step is left by the
		//transitions downstream of that macro-step.
		issues.push(
			...analyseStepLinks(step.id, grafcet, source, {
				requiresPredecessor:
					step.data.initial !== true && macroRole !== "entry",
				requiresSuccessor: macroRole !== "exit",
			}),
		);

		return issues;
	}
}
