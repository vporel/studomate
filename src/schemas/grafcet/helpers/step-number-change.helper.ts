import type Program from "@/schemas/program/program.schema";
import type Grafcet from "../grafcet.schema";
import type { StepData } from "../step.schema";
import type { StepReferralKind } from "../step-referral.schema";
import MacroStepHelper from "./macro-step.helper";
import StepHelper from "./step.helper";

/** A number that changes, with the kind of step it designates. */
export type StepNumberChange = {
	kind: StepReferralKind;
	from: number;
	to: number;
};

/** What has to follow when the number of a step or of a macro changes. */
export default class StepNumberChangeHelper {
	/** The activity variables of the renumbered steps: `X5` → `X7`, `XM5` → `XM7`... */
	static toMnemonicRenames(
		changes: StepNumberChange[],
	): Record<string, string> {
		return Object.fromEntries(
			changes.map(({ kind, from, to }) => [
				StepNumberChangeHelper.getMnemonic(kind, from),
				StepNumberChangeHelper.getMnemonic(kind, to),
			]),
		);
	}

	private static getMnemonic(kind: StepReferralKind, number: number): string {
		switch (kind) {
			case "macro":
				return MacroStepHelper.getMacroMnemonic(number);
			case "macro-entry":
				return MacroStepHelper.getEntryMnemonic(number);
			case "macro-exit":
				return MacroStepHelper.getExitMnemonic(number);
			default:
				return StepHelper.getStepVariableMnemonic(number);
		}
	}

	static invert(changes: StepNumberChange[]): StepNumberChange[] {
		return changes.map(({ kind, from, to }) => ({ kind, from: to, to: from }));
	}

	/**
	 * What the references follow when a step takes a new number: none unless both numbers are
	 * valid and the new one is not already held by another step of the project.
	 *
	 * @param grafcet The grafcet holding the step, before the change.
	 */
	static forStep(
		previous: StepData,
		next: StepData,
		grafcet: Grafcet,
		programs: Record<string, Program>,
	): StepNumberChange[] {
		if (StepHelper.isEntryOrExit(previous)) return [];
		const from = StepHelper.getValidNumber(previous);
		const to = StepHelper.getValidNumber(next);
		if (from === null || to === null || from === to) return [];
		if (StepHelper.isNumberTaken(to, grafcet, programs)) return [];
		return [{ kind: "step", from, to }];
	}

	/**
	 * What the references follow when an expansion takes a new macro number: the macro-step, and
	 * the entry and exit steps of the expansion.
	 */
	static forMacro(
		expansion: Grafcet,
		next: number | "",
		programs: Record<string, Program>,
	): StepNumberChange[] {
		const from = MacroStepHelper.getValidNumber(expansion);
		if (from === null || typeof next !== "number") return [];
		if (!Number.isInteger(next) || next < 0 || next === from) return [];
		const taken = MacroStepHelper.getExpansions(programs).some(
			(other) => other.id !== expansion.id && other.macroNumber === next,
		);
		if (taken) return [];
		return (["macro", "macro-entry", "macro-exit"] as const).map((kind) => ({
			kind,
			from,
			to: next,
		}));
	}

	/** Rewrites, in place, the referrals of a grafcet that designate a renumbered step. */
	static renumberReferrals(
		grafcet: Grafcet,
		changes: StepNumberChange[],
	): void {
		const apply = (
			data: Record<string, any>,
			kindField: string,
			numberField: string,
		) => {
			const change = changes.find(
				(c) =>
					(data[kindField] ?? "step") === c.kind &&
					data[numberField] === c.from,
			);
			if (change) data[numberField] = change.to;
		};
		grafcet
			.getElementsByType("step-referral-source")
			.forEach((e) => apply(e.data, "targetKind", "targetStepNumber"));
		grafcet
			.getElementsByType("step-referral-target")
			.forEach((e) => apply(e.data, "sourceKind", "sourceStepNumber"));
	}
}
