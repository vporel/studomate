/**
 * @jest-environment jsdom
 */
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderWithI18n } from "@tests/utils/i18n";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import { selectorImplementation } from "@tests/utils/store-mocks";
import { useGrafcetStore } from "../context/GrafcetContext";
import type { MacroStepNodeType } from "../nodes/MacroStepNode";
import MacroStepProperties from "./MacroStepProperties";

jest.mock("../context/GrafcetContext");
jest.mock("@/ui/components/projects/ProjectContext");

const setMacroNumber = jest.fn();

function setup() {
	const main = buildMacroGrafcet({
		id: "main",
		macros: { m: "linked" },
		transitions: [],
	});
	const programs = {
		main,
		free: buildMacroGrafcet({ id: "free", macroNumber: 2, transitions: [] }),
		linked: buildMacroGrafcet({
			id: "linked",
			macroNumber: 1,
			transitions: [],
		}),
	};
	(useGrafcetStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({
			grafcet: main,
			workflowManager: { setMacroNumber, updateNodeData: jest.fn() },
		}),
	);
	(useProjectStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({ project: { programs } }),
	);
	const node = {
		id: "main-m",
		type: "macro-step",
		position: { x: 0, y: 0 },
		data: { expansionId: "linked" },
	} as unknown as MacroStepNodeType;
	renderWithI18n(<MacroStepProperties node={node} />);
}

afterEach(() => jest.clearAllMocks());

describe("MacroStepProperties", () => {
	it("lists the linked expansion first, then those it can be linked to", () => {
		setup();

		fireEvent.mouseDown(screen.getByRole("combobox"));

		expect(
			within(screen.getByRole("listbox"))
				.getAllByRole("option")
				.map((option) => option.textContent),
		).toEqual(["linked (M1)", "free (M2)"]);
	});

	it("renumbers the linked expansion with the typed number", () => {
		setup();
		const input = screen.getByDisplayValue("1");

		fireEvent.change(input, { target: { value: "7" } });
		fireEvent.blur(input);

		expect(setMacroNumber).toHaveBeenCalledWith("linked", 7);
	});
});
