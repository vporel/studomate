/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import PropertyNumberField from "./PropertyNumberField";

const onCommit = jest.fn();

function type(text: string) {
	render(
		<PropertyNumberField
			label="Largeur"
			value={5}
			min={1}
			max={10}
			onCommit={onCommit}
		/>,
	);
	const input = screen.getByLabelText("Largeur");
	fireEvent.change(input, { target: { value: text } });
	fireEvent.blur(input);
	return input;
}

afterEach(() => jest.clearAllMocks());

describe("PropertyNumberField", () => {
	it.each([
		["7", 7],
		["2.5", 2.5],
		["0", 1],
		["99", 10],
	])("saves %s as %s", (typed, saved) => {
		type(typed);
		expect(onCommit).toHaveBeenCalledWith(saved);
	});

	it.each(["", "abc", "1e400"])(
		"restores the value when the field is left with %j",
		(typed) => {
			const input = type(typed);

			expect(onCommit).not.toHaveBeenCalled();
			expect(input).toHaveValue(5);
		},
	);

	it("saves on Enter", () => {
		render(
			<PropertyNumberField label="Largeur" value={5} onCommit={onCommit} />,
		);
		const input = screen.getByLabelText("Largeur");
		act(() => input.focus());
		fireEvent.change(input, { target: { value: "8" } });

		fireEvent.keyDown(input, { key: "Enter" });

		expect(onCommit).toHaveBeenCalledWith(8);
	});
});
