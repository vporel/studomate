import {
	getEntryStepVariableId,
	getExitStepVariableId,
	getMacroVariableId,
	getStepActivityVariableId,
	getStepVariableId,
} from "./grafcet-variable-ids";

describe("grafcet variable ids", () => {
	it("gives a distinct id to each variable of a grafcet", () => {
		const ids = [
			getStepVariableId("g1", 1),
			getStepVariableId("g1", 2),
			getStepVariableId("g2", 1),
			getEntryStepVariableId("g1"),
			getExitStepVariableId("g1"),
			getMacroVariableId("g1"),
		];

		expect(new Set(ids).size).toBe(ids.length);
	});

	it.each([
		[{ number: 3 }, getStepVariableId("g1", 3)],
		[{ number: "" as const, macroRole: "entry" as const }, "grafcet-g1-entry"],
		[{ number: "" as const, macroRole: "exit" as const }, "grafcet-g1-exit"],
	])("picks the id of the activity variable of %j", (data, id) => {
		expect(getStepActivityVariableId("g1", data)).toBe(id);
	});
});
