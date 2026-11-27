import StepBuilder from "./builders/step.builder";

describe("Step.fixNewDataConsistency", () => {
	it.each(["entry", "exit"] as const)(
		"never makes the %s step of an expansion initial",
		(role) => {
			const step = new StepBuilder().id("s").macroRole(role).build();

			expect(step.fixNewDataConsistency({ initial: true }, step.data)).toEqual({
				initial: false,
			});
		},
	);

	it("lets an ordinary step become initial", () => {
		const step = new StepBuilder().id("s").number(1).build();

		expect(step.fixNewDataConsistency({ initial: true }, step.data)).toEqual({
			initial: true,
		});
	});
});
