import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import StepReferralHelper from "./step-referral.helper";

describe("StepReferralHelper", () => {
	it.each([
		["step", 5, "5"],
		["macro", 5, "M5"],
		["macro-entry", 0, "E0"],
		["macro-exit", 12, "S12"],
	] as const)("writes and reads back a %s referral", (kind, number, label) => {
		expect(StepReferralHelper.formatLabel(kind, number)).toBe(label);
		expect(StepReferralHelper.parseLabel(label)).toEqual({ kind, number });
	});

	it("accepts a lower case prefix and an empty text", () => {
		expect(StepReferralHelper.parseLabel(" m3 ")).toEqual({
			kind: "macro",
			number: 3,
		});
		expect(StepReferralHelper.parseLabel("")).toEqual({
			kind: "step",
			number: "",
		});
		expect(StepReferralHelper.formatLabel("macro", "")).toBe("");
	});

	it.each(["M", "X3", "3M", "-1", "1.5"])("rejects %p", (text) => {
		expect(StepReferralHelper.parseLabel(text)).toBeNull();
	});

	describe("resolve", () => {
		const expansion = buildMacroGrafcet({
			id: "exp",
			macroNumber: 4,
			macros: { nested: "inner" },
			transitions: [["E", "VRAI", "40"]],
		});
		const inner = buildMacroGrafcet({
			id: "inner",
			macroNumber: 6,
			transitions: [],
		});
		const programs = { exp: expansion, inner };
		const resolve = (
			kind: "step" | "macro" | "macro-entry" | "macro-exit",
			n: number,
		) => StepReferralHelper.resolve(kind, n, expansion, programs)?.id;

		it("designates a step, a macro-step, the entry or the exit", () => {
			expect(resolve("step", 40)).toBe("exp-40");
			expect(resolve("macro", 6)).toBe("exp-nested");
			expect(resolve("macro-entry", 4)).toBe("exp-E");
			expect(resolve("macro-exit", 4)).toBe("exp-S");
		});

		it("finds nothing under another number", () => {
			expect(resolve("step", 4)).toBeUndefined();
			expect(resolve("macro", 4)).toBeUndefined();
			expect(resolve("macro-entry", 6)).toBeUndefined();
		});
	});
});
