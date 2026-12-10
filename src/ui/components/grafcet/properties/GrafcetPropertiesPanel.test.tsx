/**
 * @jest-environment jsdom
 */
import { Dialect } from "@/expression-language/dialect.enum";
import CommandsStack from "@/schemas/commands/commands-stack.schema";
import ActionBuilder from "@/schemas/grafcet/builders/action.builder";
import CommentBuilder from "@/schemas/grafcet/builders/comment.builder";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import JunctionAndStartBuilder from "@/schemas/grafcet/builders/junction-and-start.builder";
import StepBuilder from "@/schemas/grafcet/builders/step.builder";
import StepReferralSourceBuilder from "@/schemas/grafcet/builders/step-referral-source.builder";
import TransitionBuilder from "@/schemas/grafcet/builders/transition.builder";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import { useAppContext } from "@/ui/components/AppContext";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { createGrafcetStore } from "@/ui/stores/grafcet/grafcet.store";
import { GRAFCET_PAGE_BORDER } from "@/ui/utils/grafcet/grafcet-utils";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import { act, fireEvent, screen, within } from "@testing-library/react";
import { renderWithI18n } from "@tests/utils/i18n";
import { selectorImplementation } from "@tests/utils/store-mocks";
import { useStore } from "zustand";
import {
	useGrafcetContext,
	useGrafcetStore,
	useGrafcetStoreApi,
} from "../context/GrafcetContext";
import GrafcetPropertiesPanel from "./GrafcetPropertiesPanel";

jest.mock("../context/GrafcetContext");
jest.mock("@/ui/components/AppContext");
jest.mock("@/ui/components/projects/ProjectContext");

let store: ReturnType<typeof createGrafcetStore>;
const setViewAppearance = jest.fn();

function setup({
	selected = [] as string[],
	shown = true,
	mode = ProjectMode.DESIGN,
	editingEnabled = true,
	scene3dSidePanel = false,
	receptivity = "",
} = {}) {
	const grafcet = new GrafcetBuilder()
		.addStep(new StepBuilder().id("step").number(1).build())
		.addTransition(
			new TransitionBuilder().id("transition").expression(receptivity).build(),
		)
		.addAction(new ActionBuilder().id("action").position(100, 100).build())
		.addComment(
			new CommentBuilder()
				.id("comment")
				.text("Note")
				.position(100, 200)
				.build(),
		)
		.addJunctionAndStart(
			new JunctionAndStartBuilder().id("junction").position(100, 300).build(),
		)
		.addStepReferralSource(
			new StepReferralSourceBuilder()
				.id("referral")
				.targetStepNumber(3)
				.build(),
		)
		.build();
	store = createGrafcetStore(
		grafcet,
		new CommandsStack<Grafcet>(100),
		() => Dialect.FR,
	);
	select(...selected);
	(useGrafcetStore as unknown as jest.Mock).mockImplementation((selector) =>
		useStore(store, selector),
	);
	(useGrafcetStoreApi as jest.Mock).mockReturnValue(store);
	(useGrafcetContext as jest.Mock).mockReturnValue({ store });
	(useAppContext as jest.Mock).mockReturnValue({
		viewAppearance: { explorer: true, grafcetProperties: shown },
		setViewAppearance,
	});
	(useProjectStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({
			mode,
			editingEnabled,
			activePageId: grafcet.id,
			pagesData: {},
			ui: { scene3dSidePanelVisible: scene3dSidePanel },
			project: scene3dSidePanel ? { scene3d: {}, programs: {} } : null,
		}),
	);
	return renderWithI18n(<GrafcetPropertiesPanel />);
}

function select(...ids: string[]) {
	store.setState((state) => ({
		nodes: state.nodes.map((n) => ({ ...n, selected: ids.includes(n.id) })),
	}));
}

const element = (id: string) =>
	store.getState().grafcet.getElementById<any>(id)!;

const field = (label: string) => screen.getByLabelText(label);

function choose(label: string, option: string) {
	fireEvent.mouseDown(screen.getByRole("combobox", { name: label }));
	fireEvent.click(
		within(screen.getByRole("listbox")).getByRole("option", { name: option }),
	);
}

function type(label: string, value: string) {
	fireEvent.change(field(label), { target: { value } });
	fireEvent.blur(field(label));
}

afterEach(() => jest.clearAllMocks());

describe("GrafcetPropertiesPanel", () => {
	it.each([
		["hidden from the View menu", { shown: false }],
		["during the simulation", { mode: ProjectMode.SIMULATION }],
		["on a read-only grafcet", { editingEnabled: false }],
		["next to the side panel", { scene3dSidePanel: true }],
	])("is not shown when %s", (_label, options) => {
		const { container } = setup(options);
		expect(container).toBeEmptyDOMElement();
	});

	it("closes itself with its cross, like from the View menu", () => {
		setup();

		fireEvent.click(screen.getByLabelText("Fermer"));

		const update = setViewAppearance.mock.calls[0][0];
		expect(update({ explorer: true, grafcetProperties: true })).toEqual({
			explorer: true,
			grafcetProperties: false,
		});
	});

	it("is the anchor of its step in the editor tour", () => {
		const { container } = setup();
		expect(
			container.querySelector('[data-tour="properties"]'),
		).toBeInTheDocument();
	});

	it("shows the size of the page without a selection, and resizes it", () => {
		setup();
		expect(field("Largeur")).toHaveValue(794);

		type("Largeur", "994");

		expect(store.getState().grafcet.getPageSize()).toEqual({
			width: 994,
			height: 1123,
		});
		expect(field("Largeur")).toHaveValue(994);
	});

	it("keeps a typed size that is not on the grid", () => {
		setup();

		type("Largeur", "1000");

		expect(store.getState().grafcet.getPageSize().width).toBe(1000);
		expect(field("Largeur")).toHaveValue(1000);
	});

	it("never makes the page smaller than the default one", () => {
		setup();

		type("Hauteur", "200");

		expect(store.getState().grafcet.getPageSize().height).toBe(1123);
		expect(field("Hauteur")).toHaveValue(1123);
	});

	it("never makes the page larger than the maximum one", () => {
		setup();

		type("Largeur", "100000");

		expect(store.getState().grafcet.getPageSize().width).toBe(1588);
		expect(field("Largeur")).toHaveValue(1588);
	});

	it("only counts the elements of a multiple selection", () => {
		setup({ selected: ["step", "comment"] });
		expect(screen.getByText("2 éléments sélectionnés")).toBeInTheDocument();
		expect(screen.queryByLabelText("Largeur")).not.toBeInTheDocument();
	});

	it("edits the number and the initial flag of a step", () => {
		setup({ selected: ["step"] });

		type("Numéro", "7");
		fireEvent.click(field("Étape initiale"));

		expect(element("step").data).toMatchObject({ number: 7, initial: true });
	});

	it("drops a step number that is not one", () => {
		setup({ selected: ["step"] });

		type("Numéro", "abc");

		expect(element("step").data.number).toBe(1);
		expect(field("Numéro")).toHaveValue("1");
	});

	it("saves the receptivity of a transition", () => {
		setup({ selected: ["transition"] });

		type("Réceptivité", "a ET b");

		expect(element("transition").data.expression).toBe("a ET b");
	});

	it("wraps the receptivity of a transition in the chosen edge", () => {
		setup({ selected: ["transition"] });
		type("Réceptivité", "a ET b");

		choose("Front", "Montant ↑");

		expect(element("transition").data.expression).toBe("↑(a ET b)");
	});

	it("offers no edge on an assignment receptivity", () => {
		setup({ selected: ["transition"], receptivity: "a := b" });

		expect(screen.getByRole("combobox", { name: "Front" })).toHaveAttribute(
			"aria-disabled",
			"true",
		);
	});

	it("changes the type, then the mode, and saves the expression of an action", () => {
		setup({ selected: ["action"] });

		choose("Type", "Variable numérique");
		choose("Mode d'exécution", "Front montant");
		type("Expression", "n := n + 1");

		expect(element("action").data).toMatchObject({
			type: "numeric_variable",
			executionMode: "rising_edge",
			expression: "n := n + 1",
		});
	});

	it("has no mode for a text action", () => {
		setup({ selected: ["action"] });

		choose("Type", "Texte");

		expect(
			screen.queryByRole("combobox", { name: "Mode d'exécution" }),
		).not.toBeInTheDocument();
	});

	it("breaks the line of a comment on Enter, and saves it on blur", () => {
		setup({ selected: ["comment"] });
		const text = field("Texte");
		act(() => text.focus());
		fireEvent.change(text, { target: { value: "Line 1" } });

		fireEvent.keyDown(text, { key: "Enter" });
		expect(element("comment").data.text).toBe("Note");

		fireEvent.blur(text);
		expect(element("comment").data.text).toBe("Line 1");
	});

	it("drops a referral label that designates nothing, and saves a valid one", () => {
		setup({ selected: ["referral"] });

		type("Étape de destination", "X");
		expect(element("referral").data.targetStepNumber).toBe(3);

		type("Étape de destination", "M5");
		expect(element("referral").data).toMatchObject({
			targetKind: "macro",
			targetStepNumber: 5,
		});
	});

	it("saves a text being typed on its own element when the selection changes", () => {
		setup({ selected: ["comment"] });
		fireEvent.change(field("Texte"), { target: { value: "Changed" } });

		act(() => select("transition"));

		expect(element("comment").data.text).toBe("Changed");
		expect(element("transition").data.expression).toBe("");
	});

	it("does not fail when the element being typed in is deleted", () => {
		setup({ selected: ["comment"] });
		fireEvent.change(field("Texte"), { target: { value: "Changed" } });

		act(() => store.getState().workflowManager.deleteNodes(["comment"]));

		expect(element("comment")).toBeFalsy();
	});

	it.each([
		["action", "5000", 300],
		["action", "10", 100],
		["comment", "400", 400],
		["comment", "10", 150],
	])("bounds the width of the %s typed as %s", (id, typed, expected) => {
		setup({ selected: [id] });

		type("Largeur", typed);

		expect(element(id).size.width).toBe(expected);
		expect(store.getState().nodes.find((n) => n.id === id)!.width).toBe(
			expected,
		);
	});

	it("keeps a resized node inside the page", () => {
		setup({ selected: ["comment"] });

		type("Largeur", "5000");

		expect(element("comment").position.x + element("comment").size.width).toBe(
			794 - GRAFCET_PAGE_BORDER,
		);
	});

	it("shows an undone resize on the node and in the field", () => {
		setup({ selected: ["comment"] });
		type("Largeur", "400");

		act(() => store.getState().commandsStackManager.undoOperation());

		expect(store.getState().nodes.find((n) => n.id === "comment")!.width).toBe(
			150,
		);
		expect(field("Largeur")).toHaveValue(150);
	});

	it("has no size fields for a step", () => {
		setup({ selected: ["step"] });
		expect(screen.queryByLabelText("Largeur")).not.toBeInTheDocument();
	});

	it("adds and deletes the branches of a junction, keeping two", () => {
		const { container } = setup({ selected: ["junction"] });
		const panel = within(container);
		expect(panel.getByLabelText("Supprimer la branche 1")).toBeDisabled();

		fireEvent.click(panel.getByText("Ajouter une branche"));
		expect(element("junction").data.branchesOrder).toHaveLength(3);

		fireEvent.click(panel.getByLabelText("Supprimer la branche 3"));
		expect(element("junction").data.branchesOrder).toHaveLength(2);
	});
});
