/**
 * @jest-environment jsdom
 */
import { fireEvent, render } from "@testing-library/react";
import { getMacroVariableId } from "@/project-analyser/analysers/grafcet/grafcet-variable-ids";
import {
	useProjectContext,
	useProjectStore,
} from "@/ui/components/projects/ProjectContext";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import { fakeStoreApi, selectorImplementation } from "@tests/utils/store-mocks";
import { useGrafcetStore } from "../context/GrafcetContext";
import MacroStepNode, { MacroStepNodeType } from "./MacroStepNode";

jest.mock("../context/GrafcetContext");
jest.mock("@/ui/components/projects/ProjectContext");
jest.mock("@/ui/lib/react-flow/HandleWithConnectionsLimit", () => ({
	__esModule: true,
	default: () => null,
}));

function setup({ expansionId = "exp", active = false } = {}) {
	const expansion = buildMacroGrafcet({
		id: "exp",
		macroNumber: 5,
		transitions: [],
	});
	const workflowManager = { setMacroNumber: jest.fn() };
	const pagesManager = { openPage: jest.fn() };
	const state = {
		project: {
			programs: { exp: expansion },
			getGrafcet: (id: string) => (id === "exp" ? expansion : undefined),
		},
		editingEnabled: true,
		mode: ProjectMode.DESIGN,
		pagesManager,
		simulationVariablesStates: {
			[getMacroVariableId("exp")]: { value: active },
		},
	};
	(useGrafcetStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({ highlightedNodesIds: [], workflowManager }),
	);
	(useProjectStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation(state),
	);
	(useProjectContext as jest.Mock).mockReturnValue(fakeStoreApi(state));

	render(
		<MacroStepNode
			{...({
				id: "m",
				data: { expansionId },
				selected: false,
			} as unknown as React.ComponentProps<typeof MacroStepNode> &
				MacroStepNodeType)}
		/>,
	);
	const input = () =>
		document.querySelector<HTMLInputElement>(".macro_step_node__input")!;
	const label = () => document.querySelector(".macro_step_node__label")!;
	const square = () => document.querySelector(".grafcet-macro-step-node")!;
	return { workflowManager, pagesManager, input, label, square };
}

describe("MacroStepNode", () => {
	it("shows the number carried by the expansion", () => {
		const { label, input } = setup();

		expect(label()).toHaveTextContent("M");
		expect(input().value).toBe("5");
	});

	it("opens the expansion on a double click outside the label", () => {
		const { square, pagesManager } = setup();

		fireEvent.doubleClick(square());

		expect(pagesManager.openPage).toHaveBeenCalledWith(
			expect.objectContaining({ id: "exp", type: "grafcet" }),
		);
	});

	it("renumbers the macro from a double click on its label", () => {
		const { label, input, workflowManager, pagesManager } = setup();

		fireEvent.doubleClick(label());
		fireEvent.change(input(), { target: { value: "8" } });
		fireEvent.blur(input());

		expect(workflowManager.setMacroNumber).toHaveBeenCalledWith("exp", 8);
		expect(pagesManager.openPage).not.toHaveBeenCalled();
	});

	it.each(["1a", "-1", "1.5", " "])(
		"keeps the number when %j is typed or pasted",
		(value) => {
			const { label, input, workflowManager } = setup();

			fireEvent.doubleClick(label());
			fireEvent.change(input(), { target: { value } });
			fireEvent.blur(input());

			expect(workflowManager.setMacroNumber).not.toHaveBeenCalled();
			expect(input().value).toBe("5");
		},
	);

	it("accepts an emptied number", () => {
		const { label, input, workflowManager } = setup();

		fireEvent.doubleClick(label());
		fireEvent.change(input(), { target: { value: "" } });
		fireEvent.blur(input());

		expect(workflowManager.setMacroNumber).toHaveBeenCalledWith("exp", "");
	});

	it("has no number and nothing to rename without an expansion", () => {
		const { label, input, workflowManager } = setup({
			expansionId: "missing",
		});

		fireEvent.doubleClick(label());
		fireEvent.blur(input());

		expect(input().value).toBe("");
		expect(workflowManager.setMacroNumber).not.toHaveBeenCalled();
	});

	it("lets the number take the colours of the square", () => {
		const { input } = setup({ active: true });

		expect(input().style.background).toBe("transparent");
		expect(input().style.color).toBe("inherit");
	});

	it("lights up while the macro is active in the simulation", () => {
		const { square } = setup({ active: true });

		expect(square()).toHaveStyle({ color: "rgb(255, 255, 255)" });
	});
});
