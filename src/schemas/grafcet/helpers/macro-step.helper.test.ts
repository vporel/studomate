import Program from "@/schemas/program/program.schema";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import MacroStepHelper from "./macro-step.helper";

const grafcet = (id: string, macros: Record<string, string> = {}) =>
	buildMacroGrafcet({ id, macros, transitions: [] });
const expansion = (
	id: string,
	macroNumber: number,
	macros: Record<string, string> = {},
) => buildMacroGrafcet({ id, macroNumber, macros, transitions: [] });
const byId = (...programs: Program[]) =>
	Object.fromEntries(programs.map((p) => [p.id, p]));

describe("MacroStepHelper", () => {
	const inner = expansion("inner", 2);
	const outer = expansion("outer", 1, { mi: "inner" });
	const main = grafcet("main", { mo: "outer" });
	const orphan = expansion("orphan", 7);
	const programs = byId(main, outer, inner, orphan);

	it("gives the activity mnemonics of a macro number", () => {
		expect(MacroStepHelper.getMacroMnemonic(5)).toBe("XM5");
		expect(MacroStepHelper.getEntryMnemonic(5)).toBe("XE5");
		expect(MacroStepHelper.getExitMnemonic(5)).toBe("XS5");
	});

	it("resolves the expansion of a macro-step only to a macro expansion", () => {
		const resolve = (expansionId: string) =>
			MacroStepHelper.getExpansion({ expansionId }, programs);

		expect(resolve("outer")).toBe(outer);
		expect(resolve("main")).toBeUndefined();
		expect(resolve("missing")).toBeUndefined();
	});

	it("reads the macro number from the expansion", () => {
		expect(
			MacroStepHelper.getMacroNumber({ expansionId: "outer" }, programs),
		).toBe(1);
		expect(
			MacroStepHelper.getMacroNumber({ expansionId: "missing" }, programs),
		).toBeNull();
	});

	it("finds the owner of an expansion, and tells the orphan ones", () => {
		expect(MacroStepHelper.getOwner(inner, programs)).toBe(outer);
		expect(MacroStepHelper.isOrphan(outer, programs)).toBe(false);
		expect(MacroStepHelper.isOrphan(orphan, programs)).toBe(true);
	});

	it("lists the nested expansions, the innermost first", () => {
		expect(MacroStepHelper.getNestedExpansions(main, programs)).toEqual([
			inner,
			outer,
		]);
	});

	it("detects an expansion containing itself, directly or not", () => {
		const self = expansion("self", 1, { m: "self" });
		const a = expansion("a", 2, { m: "b" });
		const b = expansion("b", 3, { m: "a" });
		const cyclic = byId(self, a, b);

		expect(MacroStepHelper.isInCycle(self, cyclic)).toBe(true);
		expect(MacroStepHelper.isInCycle(a, cyclic)).toBe(true);
		expect(MacroStepHelper.getNestedExpansions(a, cyclic)).toEqual([b]);
		expect(MacroStepHelper.isInCycle(outer, programs)).toBe(false);
	});

	it("proposes the number after the highest macro of the project", () => {
		expect(MacroStepHelper.getNextMacroNumber(programs)).toBe(8);
		expect(MacroStepHelper.getNextMacroNumber(byId(main))).toBe(1);
	});

	it("offers to link neither the grafcet itself, nor one containing it, nor a linked one", () => {
		const container = expansion("container", 8, { m: "target" });
		const target = expansion("target", 9);
		const among = { ...programs, container, target };
		const linkable = (grafcet: typeof main) =>
			MacroStepHelper.getLinkableExpansions(grafcet, among).map((g) => g.id);

		expect(linkable(main)).toEqual(["orphan", "container"]);
		expect(linkable(target)).toEqual(["orphan"]);
		expect(linkable(orphan)).toEqual(["container"]);
	});

	it("tells why an expansion cannot be linked", () => {
		const refusal = (target: typeof main, grafcet: typeof main) =>
			MacroStepHelper.getLinkRefusal(target, grafcet, programs);

		expect(refusal(inner, main)).toEqual({
			reason: "already-linked",
			owner: outer,
		});
		expect(refusal(orphan, orphan)).toEqual({ reason: "cycle" });
		expect(refusal(orphan, main)).toBeNull();
	});
});

describe("MacroStepHelper.getActivityMnemonic", () => {
	const grafcet = (macroNumber?: number) =>
		buildMacroGrafcet({ id: "g", macroNumber, transitions: [] });

	it.each([
		[5, "XM5"],
		[0, "XM0"],
	])("names the variable of the expansion of M%i", (macroNumber, mnemonic) => {
		expect(MacroStepHelper.getActivityMnemonic(grafcet(macroNumber))).toBe(
			mnemonic,
		);
	});

	it.each(["" as const, -1, 1.5])(
		"returns null for an expansion numbered %j",
		(macroNumber) => {
			const expansion = grafcet(1);
			expansion.macroNumber = macroNumber;

			expect(MacroStepHelper.getActivityMnemonic(expansion)).toBeNull();
		},
	);

	it("returns null for a grafcet that is no expansion", () => {
		expect(MacroStepHelper.getActivityMnemonic(grafcet())).toBeNull();
	});
});
