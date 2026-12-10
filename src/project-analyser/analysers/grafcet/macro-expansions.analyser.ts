import ProjectAnalyserIssue from "@/project-analyser/project.analyser.issue";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import MacroStepHelper from "@/schemas/grafcet/helpers/macro-step.helper";
import Project from "@/schemas/project/project.schema";

/** Project rule: a macro number is carried by a single executed expansion. */
export function checkDuplicateMacroNumbers(
	project: Project,
): ProjectAnalyserIssue[] {
	const expansionsByNumber = new Map<number, Grafcet[]>();
	for (const grafcet of project.getExecutedGrafcets()) {
		if (!grafcet.isMacroExpansion()) continue;
		const macroNumber = MacroStepHelper.getValidNumber(grafcet);
		if (macroNumber === null) continue;
		const list = expansionsByNumber.get(macroNumber);
		if (list) list.push(grafcet);
		else expansionsByNumber.set(macroNumber, [grafcet]);
	}
	return [...expansionsByNumber]
		.filter(([, expansions]) => expansions.length > 1)
		.map(
			([macroNumber, expansions]) =>
				new ProjectAnalyserIssue(
					"error",
					"PROJECT_DUPLICATE_MACRO_NUMBER",
					{ sourceType: "project", sourceId: project.id },
					{
						macroNumber,
						grafcetNames: expansions.map((g) => `"${g.name}"`).join(", "),
					},
				),
		);
}

/**
 * Project rules on the links between macro-steps and expansions: an expansion belongs to a single
 * macro-step and never contains itself. An expansion caught in a cycle is reached by no executed
 * grafcet, so every expansion of the project is checked for it.
 */
export function checkMacroExpansionLinks(
	project: Project,
): ProjectAnalyserIssue[] {
	const executedIds = new Set(project.getExecutedGrafcets().map((g) => g.id));
	return MacroStepHelper.getExpansions(project.programs).flatMap(
		(expansion) => {
			const issues: ProjectAnalyserIssue[] = [];
			const source = { sourceType: "project" as const, sourceId: project.id };
			const params = { grafcetName: expansion.name };
			const executedOwners = MacroStepHelper.getOwners(
				expansion.id,
				project.programs,
			).filter(({ grafcet }) => executedIds.has(grafcet.id));
			if (executedOwners.length > 1) {
				issues.push(
					new ProjectAnalyserIssue(
						"error",
						"MACRO_STEP_EXPANSION_SHARED",
						source,
						params,
					),
				);
			}
			if (MacroStepHelper.isInCycle(expansion, project.programs)) {
				issues.push(
					new ProjectAnalyserIssue(
						"error",
						"MACRO_EXPANSION_CYCLE",
						source,
						params,
					),
				);
			}
			return issues;
		},
	);
}
