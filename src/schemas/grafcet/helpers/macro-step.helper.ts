import type Program from "@/schemas/program/program.schema";
import type Grafcet from "../grafcet.schema";
import type MacroStep from "../macro-step.schema";

type Programs = Record<string, Program>;

export type MacroStepOwner = { grafcet: Grafcet; macroStep: MacroStep };

export type MacroLinkRefusal =
	{ reason: "already-linked"; owner: Grafcet } | { reason: "cycle" };

/** Rules of the macro-steps that span several programs of a project. */
export default class MacroStepHelper {
	static getMacroMnemonic(macroNumber: number): string {
		return `XM${macroNumber}`;
	}

	static getEntryMnemonic(macroNumber: number): string {
		return `XE${macroNumber}`;
	}

	static getExitMnemonic(macroNumber: number): string {
		return `XS${macroNumber}`;
	}

	/** The macro number of an expansion when it is a valid one (an integer, 0 or more). */
	static getValidNumber(expansion: Grafcet): number | null {
		const n = expansion.macroNumber;
		return typeof n === "number" && Number.isInteger(n) && n >= 0 ? n : null;
	}

	/** The XM variable a grafcet generates, `null` unless it is an expansion with a valid number. */
	static getActivityMnemonic(grafcet: Grafcet): string | null {
		if (!grafcet.isMacroExpansion()) return null;
		const macroNumber = MacroStepHelper.getValidNumber(grafcet);
		return macroNumber === null
			? null
			: MacroStepHelper.getMacroMnemonic(macroNumber);
	}

	private static getGrafcets(programs: Programs): Grafcet[] {
		return Object.values(programs).filter(
			(program): program is Grafcet => program.type === "grafcet",
		);
	}

	static getExpansions(programs: Programs): Grafcet[] {
		return MacroStepHelper.getGrafcets(programs).filter((grafcet) =>
			grafcet.isMacroExpansion(),
		);
	}

	/** The expansion a macro-step is linked to, if that program exists and is an expansion. */
	static getExpansion(
		data: { expansionId: string },
		programs: Programs,
	): Grafcet | undefined {
		const program = programs[data.expansionId];
		if (program?.type !== "grafcet") return undefined;
		const grafcet = program as Grafcet;
		return grafcet.isMacroExpansion() ? grafcet : undefined;
	}

	/** The macro number shown by a macro-step, `null` without a linked expansion or number. */
	static getMacroNumber(
		data: { expansionId: string },
		programs: Programs,
	): number | null {
		const expansion = MacroStepHelper.getExpansion(data, programs);
		return expansion ? MacroStepHelper.getValidNumber(expansion) : null;
	}

	/** Every macro-step of the project linked to the expansion. */
	static getOwners(expansionId: string, programs: Programs): MacroStepOwner[] {
		return MacroStepHelper.getGrafcets(programs).flatMap((grafcet) =>
			grafcet
				.getMacroSteps()
				.filter((macroStep) => macroStep.data.expansionId === expansionId)
				.map((macroStep) => ({ grafcet, macroStep })),
		);
	}

	/** The grafcet holding the macro-step of the expansion. */
	static getOwner(expansion: Grafcet, programs: Programs): Grafcet | undefined {
		return MacroStepHelper.getOwners(expansion.id, programs)[0]?.grafcet;
	}

	static isOrphan(expansion: Grafcet, programs: Programs): boolean {
		return MacroStepHelper.getOwners(expansion.id, programs).length === 0;
	}

	/**
	 * Why a macro-step of the grafcet cannot be linked to the expansion, `null` when it can. An
	 * expansion is linked to a single macro-step, and never ends up containing itself.
	 */
	static getLinkRefusal(
		expansion: Grafcet,
		grafcet: Grafcet,
		programs: Programs,
	): MacroLinkRefusal | null {
		const owner = MacroStepHelper.getOwner(expansion, programs);
		if (owner) return { reason: "already-linked", owner };
		const containsGrafcet =
			expansion.id === grafcet.id ||
			MacroStepHelper.getNestedExpansions(expansion, programs).some(
				(nested) => nested.id === grafcet.id,
			);
		return containsGrafcet ? { reason: "cycle" } : null;
	}

	/** The expansions a macro-step of the grafcet can be linked to. */
	static getLinkableExpansions(
		grafcet: Grafcet,
		programs: Programs,
	): Grafcet[] {
		return MacroStepHelper.getExpansions(programs).filter(
			(expansion) =>
				MacroStepHelper.getLinkRefusal(expansion, grafcet, programs) === null,
		);
	}

	/**
	 * The expansions reached from the macro-steps of a grafcet, the innermost first. Each one is
	 * listed once and the grafcet itself never is, even when the macro-steps form a cycle.
	 */
	static getNestedExpansions(grafcet: Grafcet, programs: Programs): Grafcet[] {
		const visited = new Set([grafcet.id]);
		const result: Grafcet[] = [];
		const visit = (current: Grafcet) => {
			for (const macroStep of current.getMacroSteps()) {
				const expansion = MacroStepHelper.getExpansion(
					macroStep.data,
					programs,
				);
				if (!expansion || visited.has(expansion.id)) continue;
				visited.add(expansion.id);
				visit(expansion);
				result.push(expansion);
			}
		};
		visit(grafcet);
		return result;
	}

	/** Whether the expansion contains, directly or not, a macro-step linked to itself. */
	static isInCycle(expansion: Grafcet, programs: Programs): boolean {
		return [
			expansion,
			...MacroStepHelper.getNestedExpansions(expansion, programs),
		].some((grafcet) =>
			grafcet
				.getMacroSteps()
				.some((macroStep) => macroStep.data.expansionId === expansion.id),
		);
	}

	/** The number proposed to a new macro: after the highest of the project, 1 without any. */
	static getNextMacroNumber(programs: Programs): number {
		const numbers = MacroStepHelper.getExpansions(programs).flatMap((g) => {
			const n = MacroStepHelper.getValidNumber(g);
			return n === null ? [] : [n];
		});
		return numbers.length === 0 ? 1 : Math.max(...numbers) + 1;
	}
}
