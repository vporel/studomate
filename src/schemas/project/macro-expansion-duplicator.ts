import { createRandomId } from "@/ids";
import Grafcet from "../grafcet/grafcet.schema";
import MacroStepHelper from "../grafcet/helpers/macro-step.helper";
import StepHelper from "../grafcet/helpers/step.helper";
import type { StepReferralKind } from "../grafcet/step-referral.schema";
import type Project from "./project.schema";

type NumberMaps = {
	steps: Map<number, number>;
	macros: Map<number, number>;
};

/**
 * Adds to a project a full copy of a macro expansion, its nested expansions included, as the
 * expansion of new macros: new macro numbers, internal steps numbered from macro × 10 with
 * numbers unused in the project, and the expressions and referrals of the copies pointing to the copied steps.
 */
export default class MacroExpansionDuplicator {
	/** @returns The copy of the expansion, or null when the project has no such expansion. */
	static duplicate(project: Project, expansionId: string): Grafcet | null {
		const source = MacroStepHelper.getExpansion(
			{ expansionId },
			project.programs,
		);
		if (!source) return null;
		const numbers: NumberMaps = { steps: new Map(), macros: new Map() };
		const copies: Grafcet[] = [];
		const copy = MacroExpansionDuplicator.copyExpansion(
			project,
			source,
			numbers,
			copies,
			new Set(),
		);
		MacroExpansionDuplicator.rewriteReferences(project, copies, numbers);
		return copy;
	}

	private static copyExpansion(
		project: Project,
		source: Grafcet,
		numbers: NumberMaps,
		copies: Grafcet[],
		ancestorIds: Set<string>,
	): Grafcet {
		const nestedSources = new Map(
			source
				.getMacroSteps()
				.map((macroStep) => [
					macroStep.id,
					MacroStepHelper.getExpansion(macroStep.data, project.programs),
				]),
		);
		const copy = source.copy();
		copy.id = createRandomId();
		const macroNumber = MacroStepHelper.getNextMacroNumber(project.programs);
		const previousNumber = MacroStepHelper.getValidNumber(source);
		if (previousNumber !== null)
			numbers.macros.set(previousNumber, macroNumber);
		copy.macroNumber = macroNumber;
		copy.name = project.availableMacroExpansionName(macroNumber);

		MacroExpansionDuplicator.renumberSteps(project, copy, numbers.steps);
		const ids = copy.regenerateIds(createRandomId);
		project.addProgram(copy);
		copies.push(copy);

		const path = new Set([...ancestorIds, source.id]);
		for (const [previousId, nested] of nestedSources) {
			const macroStep = copy.macroSteps[ids.get(previousId)!];
			macroStep.updateData({
				expansionId:
					nested && !path.has(nested.id)
						? MacroExpansionDuplicator.copyExpansion(
								project,
								nested,
								numbers,
								copies,
								path,
							).id
						: "",
			});
		}
		return copy;
	}

	private static renumberSteps(
		project: Project,
		copy: Grafcet,
		stepNumbers: Map<number, number>,
	): void {
		const numbered = Object.values(copy.steps)
			.flatMap((step) => {
				const number = StepHelper.getValidNumber(step.data);
				return number === null ? [] : [{ step, number }];
			})
			.sort((a, b) => a.number - b.number);
		numbered.forEach(({ step }) => step.updateData({ number: "" }));
		for (const { step, number } of numbered) {
			const next = StepHelper.getNextAvailableNumber(copy, project.programs);
			step.updateData({ number: next });
			stepNumbers.set(number, next);
		}
	}

	private static rewriteReferences(
		project: Project,
		copies: Grafcet[],
		{ steps, macros }: NumberMaps,
	): void {
		const renames: Record<string, string> = {};
		const rename = (from: string, to: string) => {
			if (from !== to) renames[from] = to;
		};
		for (const [from, to] of steps)
			rename(
				StepHelper.getStepVariableMnemonic(from),
				StepHelper.getStepVariableMnemonic(to),
			);
		for (const [from, to] of macros) {
			rename(
				MacroStepHelper.getMacroMnemonic(from),
				MacroStepHelper.getMacroMnemonic(to),
			);
			rename(
				MacroStepHelper.getEntryMnemonic(from),
				MacroStepHelper.getEntryMnemonic(to),
			);
			rename(
				MacroStepHelper.getExitMnemonic(from),
				MacroStepHelper.getExitMnemonic(to),
			);
		}

		const renumber = (kind: StepReferralKind, number: number | "") => {
			if (number === "") return number;
			return (kind === "step" ? steps : macros).get(number) ?? number;
		};
		for (const copy of copies) {
			copy.renameVariableReferences(renames, project.dialect);
			for (const referral of Object.values(copy.stepsReferralsSources)) {
				const { targetKind, targetStepNumber } = referral.data;
				referral.updateData({
					targetStepNumber: renumber(targetKind, targetStepNumber),
				});
			}
			for (const referral of Object.values(copy.stepsReferralsTargets)) {
				const { sourceKind, sourceStepNumber } = referral.data;
				referral.updateData({
					sourceStepNumber: renumber(sourceKind, sourceStepNumber),
				});
			}
		}
	}
}
