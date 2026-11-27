import type Program from "@/schemas/program/program.schema";
import type Grafcet from "../grafcet.schema";
import type MacroStep from "../macro-step.schema";
import type Step from "../step.schema";
import type { StepReferralKind } from "../step-referral.schema";
import MacroStepHelper from "./macro-step.helper";

const KIND_PREFIXES: Record<StepReferralKind, string> = {
	step: "",
	macro: "M",
	"macro-entry": "E",
	"macro-exit": "S",
};

export type StepReferralDesignation = {
	kind: StepReferralKind;
	number: number | "";
};

/** What the number of a referral designates, and how it is written ("5", "M5", "E5", "S5"). */
export default class StepReferralHelper {
	static formatLabel(
		kind: StepReferralKind,
		number: number | "" | null | undefined,
	): string {
		if (number === "" || number === null || number === undefined) return "";
		return `${KIND_PREFIXES[kind]}${number}`;
	}

	/** Inverse of `formatLabel`, `null` for a text that designates nothing. */
	static parseLabel(text: string): StepReferralDesignation | null {
		const trimmed = text.trim();
		if (trimmed === "") return { kind: "step", number: "" };
		const match = /^([MES]?)(\d+)$/i.exec(trimmed);
		if (!match) return null;
		const prefix = match[1].toUpperCase();
		const kind = (Object.keys(KIND_PREFIXES) as StepReferralKind[]).find(
			(k) => KIND_PREFIXES[k] === prefix,
		)!;
		return { kind, number: Number(match[2]) };
	}

	/**
	 * The step or macro-step of the grafcet a referral designates. `programs` is needed to read
	 * the number of the macro-steps, carried by their expansion.
	 */
	static resolve(
		kind: StepReferralKind,
		number: number | "" | null | undefined,
		grafcet: Grafcet,
		programs: Record<string, Program>,
	): Step | MacroStep | undefined {
		if (number === "" || number === null || number === undefined)
			return undefined;
		switch (kind) {
			case "macro":
				return grafcet
					.getMacroSteps()
					.find(
						(macroStep) =>
							MacroStepHelper.getMacroNumber(macroStep.data, programs) ===
							number,
					);
			case "macro-entry":
			case "macro-exit":
				if (!grafcet.isMacroExpansion() || grafcet.macroNumber !== number)
					return undefined;
				return kind === "macro-entry"
					? grafcet.getEntryStep()
					: grafcet.getExitStep();
			default:
				return grafcet.getStepByNumber(number);
		}
	}
}
