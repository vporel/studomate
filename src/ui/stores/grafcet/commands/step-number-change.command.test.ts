import { Dialect } from "@/expression-language/dialect.enum";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import StepNumberChangeCommand from "./step-number-change.command";

function build(changes = [{ kind: "step", from: 1, to: 5 }] as const) {
	const write = jest.fn();
	const grafcet = buildMacroGrafcet({
		id: "main",
		transitions: [["0", "X1", "0"]],
	});
	const command = new StepNumberChangeCommand({
		changes: [...changes],
		dialect: Dialect.FR,
		write,
	});
	return { command, write, grafcet };
}

const expression = (g: ReturnType<typeof build>["grafcet"]) =>
	g.transitions["main-t0"].data.expression;

describe("StepNumberChangeCommand", () => {
	it("rewrites the grafcet and asks the project to follow", () => {
		const { command, write, grafcet } = build();

		expect(command.execute(grafcet)).toEqual([grafcet, true]);

		expect(expression(grafcet)).toBe("X5");
		expect(write).toHaveBeenCalledWith(
			[{ kind: "step", from: 1, to: 5 }],
			"main",
		);
	});

	it("applies the inverse renumbering when cancelled", () => {
		const { command, write, grafcet } = build();
		command.execute(grafcet);

		command.cancel(grafcet);

		expect(expression(grafcet)).toBe("X1");
		expect(write).toHaveBeenLastCalledWith(
			[{ kind: "step", from: 5, to: 1 }],
			"main",
		);
	});

	it("is not a valid command without changes", () => {
		const write = jest.fn();
		const grafcet = buildMacroGrafcet({ id: "main", transitions: [] });
		const command = new StepNumberChangeCommand({
			changes: [],
			dialect: Dialect.FR,
			write,
		});

		expect(command.execute(grafcet)).toEqual([grafcet, false]);
		expect(write).not.toHaveBeenCalled();
	});
});
