import Grafcet from "@/schemas/grafcet/grafcet.schema";
import MacroNumberSetCommand from "./macro-number-set.command";

const grafcet = new Grafcet("main", "Main");

function build(previousNumber: number | "", number: number | "") {
	const write = jest.fn();
	const command = new MacroNumberSetCommand({
		expansionId: "exp",
		previousNumber,
		number,
		write,
	});
	return { command, write };
}

describe("MacroNumberSetCommand", () => {
	it("writes the new number and leaves the grafcet untouched", () => {
		const { command, write } = build(1, 5);

		expect(command.execute(grafcet)).toEqual([grafcet, true]);
		expect(write).toHaveBeenCalledWith("exp", 5);
	});

	it("writes the previous number back when cancelled", () => {
		const { command, write } = build("", 5);

		expect(command.cancel(grafcet)).toBe(grafcet);
		expect(write).toHaveBeenCalledWith("exp", "");
	});

	it("is invalid when the number does not change", () => {
		const { command, write } = build(5, 5);

		expect(command.execute(grafcet)[1]).toBe(false);
		expect(write).not.toHaveBeenCalled();
	});
});
