import {
	isStepNumberDraft,
	parseStepNumber,
	STEP_NUMBER_CODEC,
} from "./step-number-text";

describe("parseStepNumber", () => {
	it.each([
		["12", 12],
		["007", 7],
		[" 3 ", 3],
		["0", 0],
	])("reads %p as %p", (text, expected) => {
		expect(parseStepNumber(text)).toBe(expected);
	});

	it.each(["", "  ", "12a", "-3", "1.5", "1e3"])(
		"reads %p as no number",
		(text) => {
			expect(parseStepNumber(text)).toBe("");
		},
	);
});

describe("isStepNumberDraft", () => {
	it("accepts digits only, and an empty field", () => {
		expect(isStepNumberDraft("")).toBe(true);
		expect(isStepNumberDraft("42")).toBe(true);
		expect(isStepNumberDraft("4a")).toBe(false);
		expect(isStepNumberDraft("-4")).toBe(false);
		expect(isStepNumberDraft(" ")).toBe(false);
	});
});

describe("STEP_NUMBER_CODEC", () => {
	it("shows the number, an empty one as an empty text", () => {
		expect(STEP_NUMBER_CODEC.read({ number: 4 })).toBe("4");
		expect(STEP_NUMBER_CODEC.read({ number: "" })).toBe("");
	});

	it("writes the parsed number", () => {
		expect(STEP_NUMBER_CODEC.write("12a")).toEqual({ number: "" });
		expect(STEP_NUMBER_CODEC.write("12")).toEqual({ number: 12 });
	});
});
