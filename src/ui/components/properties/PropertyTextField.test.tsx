/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import PropertyTextField from "./PropertyTextField";

const onCommit = jest.fn();

function setup(props: Partial<Parameters<typeof PropertyTextField>[0]> = {}) {
	render(
		<PropertyTextField label="Nom" value="a" onCommit={onCommit} {...props} />,
	);
	const input = screen.getByLabelText("Nom");
	act(() => input.focus());
	fireEvent.change(input, { target: { value: "b" } });
	return input;
}

afterEach(() => jest.clearAllMocks());

describe("PropertyTextField", () => {
	it("saves on Enter, not while typing", () => {
		const input = setup();
		expect(onCommit).not.toHaveBeenCalled();

		fireEvent.keyDown(input, { key: "Enter" });

		expect(onCommit).toHaveBeenCalledWith("b");
	});

	it.each([
		["with Shift", {}, { shiftKey: true }],
		["when Enter breaks the line", { enterBreaksLine: true }, {}],
	])("keeps typing on Enter %s", (_label, props, event) => {
		const input = setup({ multiline: true, ...props });

		fireEvent.keyDown(input, { key: "Enter", ...event });

		expect(onCommit).not.toHaveBeenCalled();
	});

	it("saves a multiline text on Enter alone", () => {
		const input = setup({ multiline: true });

		fireEvent.keyDown(input, { key: "Enter" });

		expect(onCommit).toHaveBeenCalledWith("b");
	});

	it("drops a rejected text", () => {
		const input = setup({ reject: () => true });

		fireEvent.blur(input);

		expect(onCommit).not.toHaveBeenCalled();
		expect(input).toHaveValue("a");
	});

	it.each([
		["a message", "Nom invalide"],
		["no message", true],
	])("marks a field in error with %s", (_label, error) => {
		const input = setup({ getError: () => error });

		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(screen.queryByText("Nom invalide") !== null).toBe(error !== true);
	});
});
