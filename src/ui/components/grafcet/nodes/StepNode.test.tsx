/**
 * @jest-environment jsdom
 */
import { Dialect } from "@/expression-language/dialect.enum";
import { fireEvent, render } from "@testing-library/react";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import StepBuilder from "@/schemas/grafcet/builders/step.builder";
import { useGrafcetContext, useGrafcetStore } from "../context/GrafcetContext";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { getStepVariableId } from "@/project-analyser/analysers/grafcet/grafcet-variable-ids";
import PageVisibilityContext from "@/ui/components/pages/page-visibility-context";
import { fakeStoreApi, selectorImplementation } from "@tests/utils/store-mocks";
import StepNode, { StepNodeType } from "./StepNode";

jest.mock("../context/GrafcetContext");
jest.mock("@/ui/components/projects/ProjectContext");
// `useNodeConnections` (utilisé par ce composant) exige un vrai contexte de nœud React Flow,
// fourni seulement quand le nœud est rendu par <ReactFlow> lui-même — pas par <ReactFlowProvider>
// seul. Cette limite de connexions n'est pas ce que ce test vérifie.
jest.mock("@/ui/lib/react-flow/HandleWithConnectionsLimit", () => ({
	__esModule: true,
	default: () => null,
}));

function setup({
	number = 1,
	initial = false,
	selected = false,
	highlightedNodesIds = [] as string[],
	simulationVariablesStates = {} as Record<
		string,
		{ mnemonic: string; value: boolean }
	>,
	updateNodeData = jest.fn(),
	pageVisible = true,
} = {}) {
	const grafcet = new GrafcetBuilder()
		.id("g1")
		.addStep(
			new StepBuilder()
				.id("step-1")
				.number(number)
				.initial(initial)
				.position(0, 0)
				.build(),
		)
		.build();

	(useGrafcetContext as jest.Mock).mockReturnValue({
		store: fakeStoreApi({ grafcet, getDialect: () => Dialect.FR }),
	});
	(useGrafcetStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({
			grafcet,
			workflowManager: { updateNodeData },
			highlightedNodesIds,
		}),
	);
	(useProjectStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({ simulationVariablesStates, forcedVariables: {} }),
	);

	const props = {
		id: "step-1",
		data: { number, initial },
		selected,
		type: "step",
		position: { x: 0, y: 0 },
		dragging: false,
		zIndex: 0,
		isConnectable: true,
	} as unknown as StepNodeType & { id: string };

	render(
		<PageVisibilityContext.Provider value={pageVisible}>
			<StepNode {...(props as any)} />
		</PageVisibilityContext.Provider>,
	);

	return { updateNodeData };
}

function numberInput(): HTMLInputElement {
	return document.querySelector(".step_node__input") as HTMLInputElement;
}

describe("StepNode", () => {
	it("affiche le numéro de l'étape", () => {
		setup({ number: 7 });
		expect(numberInput().value).toBe("7");
	});

	it("marque l'étape initiale par une bordure double", () => {
		setup({ initial: true });
		expect(document.querySelector(".grafcet-step-node")).toHaveStyle({
			borderStyle: "double",
			borderWidth: "4px",
		});
	});

	it("n'applique pas la bordure double à une étape non initiale", () => {
		setup({ initial: false });
		expect(document.querySelector(".grafcet-step-node")).toHaveStyle({
			borderStyle: "solid",
			borderWidth: "1px",
		});
	});

	it("porte la classe 'highlighted' quand l'étape fait partie de highlightedNodesIds", () => {
		setup({ highlightedNodesIds: ["step-1"] });
		expect(document.querySelector(".grafcet-step-node")).toHaveClass(
			"highlighted",
		);
	});

	it("ne porte pas la classe 'highlighted' sinon", () => {
		setup({ highlightedNodesIds: ["autre-etape"] });
		expect(document.querySelector(".grafcet-step-node")).not.toHaveClass(
			"highlighted",
		);
	});

	it("prend la couleur d'étape active quand sa variable est vraie en simulation et la page visible", () => {
		setup({
			number: 1,
			simulationVariablesStates: {
				[getStepVariableId("g1", 1)]: { mnemonic: "X1", value: true },
			},
		});
		expect(document.querySelector(".grafcet-step-node")).not.toHaveStyle({
			backgroundColor: "rgb(255, 255, 255)",
		});
	});

	it("ignore l'état de simulation quand sa page n'est pas l'onglet actif (bailout PageVisibilityContext)", () => {
		setup({
			number: 1,
			pageVisible: false,
			simulationVariablesStates: {
				[getStepVariableId("g1", 1)]: { mnemonic: "X1", value: true },
			},
		});
		expect(document.querySelector(".grafcet-step-node")).toHaveStyle({
			backgroundColor: "rgb(255, 255, 255)",
		});
	});

	it("fills the step with its number field, in the colours of an active step", () => {
		setup({
			simulationVariablesStates: {
				[getStepVariableId("g1", 1)]: { mnemonic: "X1", value: true },
			},
		});

		expect(numberInput()).toHaveStyle({
			height: "100%",
			borderRadius: "5px",
			color: "rgb(255, 255, 255)",
		});
		expect(numberInput().style.backgroundColor).not.toBe("white");
	});

	it("édite le numéro au double-clic puis dispatche la commande de mise à jour au blur", () => {
		const { updateNodeData } = setup({ number: 1 });
		fireEvent.doubleClick(document.querySelector(".grafcet-step-node")!);
		const input = numberInput();

		fireEvent.change(input, { target: { value: "5" } });
		fireEvent.blur(input);

		expect(updateNodeData).toHaveBeenCalledWith("step-1", { number: 5 });
	});

	it("empties the number when a text that is not only digits is pasted", () => {
		const { updateNodeData } = setup({ number: 1 });
		fireEvent.doubleClick(document.querySelector(".grafcet-step-node")!);
		const input = numberInput();

		fireEvent.change(input, { target: { value: "12a" } });
		fireEvent.blur(input);

		expect(updateNodeData).toHaveBeenCalledWith("step-1", { number: "" });
	});
});

describe("StepNode — entry and exit steps", () => {
	it.each([
		["entry", "E5"],
		["exit", "S5"],
	] as const)(
		"writes the %s step after its macro, not editable",
		(role, label) => {
			(useGrafcetContext as jest.Mock).mockReturnValue({
				store: fakeStoreApi({ getDialect: () => Dialect.FR }),
			});
			(useGrafcetStore as unknown as jest.Mock).mockImplementation(
				selectorImplementation({
					grafcet: { id: "g1", macroNumber: 5 },
					workflowManager: {},
					highlightedNodesIds: [],
				}),
			);
			(useProjectStore as unknown as jest.Mock).mockImplementation(
				selectorImplementation({
					simulationVariablesStates: {},
					forcedVariables: {},
				}),
			);

			render(
				<StepNode
					{...({ id: "s", data: { number: "", macroRole: role } } as any)}
				/>,
			);

			expect(document.querySelector(".grafcet-step-node")).toHaveTextContent(
				label,
			);
			expect(numberInput()).toBeNull();
		},
	);
});
