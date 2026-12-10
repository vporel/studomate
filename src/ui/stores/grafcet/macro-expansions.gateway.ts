import type { StepNumberChange } from "@/schemas/grafcet/helpers/step-number-change.helper";
import type Program from "@/schemas/program/program.schema";

/** What a grafcet editor needs from the rest of the project to handle macro-steps. */
export type MacroExpansionsGateway = {
	/** Adds the expansion of a new macro and returns its id, null when refused. */
	create(): string | null;
	/** Adds a copy of an expansion and returns its id, null when there is nothing to copy. */
	duplicate(expansionId: string): string | null;
	setMacroNumber(expansionId: string, macroNumber: number | ""): void;
	/** Makes the other programs of the project follow renumbered steps or macros. */
	followStepNumberChanges(
		changes: StepNumberChange[],
		originGrafcetId: string,
	): void;
	getPrograms(): Record<string, Program>;
};

/** For a grafcet store detached from any project. */
export const NO_MACRO_EXPANSIONS: MacroExpansionsGateway = {
	create: () => null,
	duplicate: () => null,
	setMacroNumber: () => {},
	followStepNumberChanges: () => {},
	getPrograms: () => ({}),
};
