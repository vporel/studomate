import MacroStep from "@/schemas/grafcet/macro-step.schema";
import { Environment } from "@/simulator/interpreter/environment/environment";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import ProjectAnalyserIssue from "@/project-analyser/project.analyser.issue";
import GrafcetElementAnalyser, {
	ElementAnalyseIsolatedOptions,
} from "./element.analyser";
import analyseStepLinks from "./step-links.analyser";

export default class MacroStepAnalyser extends GrafcetElementAnalyser<MacroStep> {
	/** The data of a macro-step only links it to its expansion, a rule of the whole project. */
	analyseIsolated(
		_macroStep: MacroStep,
		_options: ElementAnalyseIsolatedOptions,
	): ProjectAnalyserIssue[] {
		return [];
	}

	analyseInContext(
		macroStep: MacroStep,
		grafcet: Grafcet,
		_environment: Environment,
	): ProjectAnalyserIssue[] {
		return analyseStepLinks(
			macroStep.id,
			grafcet,
			{ sourceType: "grafcet-macro-step", sourceId: macroStep.id },
			{ requiresPredecessor: true, requiresSuccessor: true },
		);
	}
}
