/**
 * @jest-environment jsdom
 */
import { Dialect } from "@/expression-language/dialect.enum";
import { fireEvent, render } from "@testing-library/react";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import TransitionBuilder from "@/schemas/grafcet/builders/transition.builder";
import { useGrafcetContext, useGrafcetStore } from "../context/GrafcetContext";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import { fakeStoreApi, selectorImplementation } from "@tests/utils/store-mocks";
import PageVisibilityContext from "@/ui/components/pages/page-visibility-context";
import TransitionNode, { TransitionNodeType } from "./TransitionNode";

jest.mock("../context/GrafcetContext");
jest.mock("@/ui/components/projects/ProjectContext");
// Voir StepNode.test.tsx : `useNodeConnections` exige le contexte de nœud interne de
// <ReactFlow>, absent en test unitaire ; la limite de connexions n'est pas ce que ce test vérifie.
jest.mock("@/ui/lib/react-flow/HandleWithConnectionsLimit", () => ({
	__esModule: true,
	default: () => null,
}));

function setup({
	expression = "I0",
	selected = false,
	highlightedNodesIds = [] as string[],
	observableExpressionsValues = {} as Record<
		string,
		{ label: string | null; value: unknown }[]
	>,
	updateNodeData = jest.fn(),
	pageVisible = true,
} = {}) {
	const grafcet = new GrafcetBuilder()
		.id("g1")
		.addTransition(
			new TransitionBuilder()
				.id("trans-1")
				.expression(expression)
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
		selectorImplementation({
			mode: ProjectMode.DESIGN,
			editingEnabled: true,
			observableExpressionsValues,
		}),
	);

	const props = {
		id: "trans-1",
		data: { expression },
		selected,
		type: "transition",
		position: { x: 0, y: 0 },
		dragging: false,
		zIndex: 0,
		isConnectable: true,
	} as unknown as TransitionNodeType & { id: string };

	const tree = (visible: boolean) => (
		<PageVisibilityContext.Provider value={visible}>
			<TransitionNode {...(props as any)} />
		</PageVisibilityContext.Provider>
	);
	const view = render(tree(pageVisible));

	return {
		updateNodeData,
		showPage: () => view.rerender(tree(true)),
	};
}

function expressionTextarea(): HTMLTextAreaElement {
	return document.querySelector(
		".transition_node__textarea",
	) as HTMLTextAreaElement;
}

describe("TransitionNode", () => {
	it("affiche la réceptivité (expression) de la transition", () => {
		setup({ expression: "I0 ET M1" });
		expect(expressionTextarea().value).toBe("I0 ET M1");
	});

	it("porte la classe 'highlighted' quand la transition fait partie de highlightedNodesIds", () => {
		setup({ highlightedNodesIds: ["trans-1"] });
		expect(document.querySelector(".grafcet-transition-node")).toHaveClass(
			"highlighted",
		);
	});

	it("ne porte pas la classe 'highlighted' sinon", () => {
		setup({ highlightedNodesIds: ["autre"] });
		expect(document.querySelector(".grafcet-transition-node")).not.toHaveClass(
			"highlighted",
		);
	});

	it("colore la réceptivité en couleur primaire quand elle est vraie pendant la simulation", () => {
		setup({
			observableExpressionsValues: {
				"trans-1": [{ label: null, value: true }],
			},
		});
		expect(expressionTextarea()).not.toHaveStyle({ color: "black" });
	});

	it("laisse la réceptivité en noir quand elle est fausse (ou hors simulation)", () => {
		setup({
			observableExpressionsValues: {
				"trans-1": [{ label: null, value: false }],
			},
		});
		expect(expressionTextarea()).toHaveStyle({ color: "rgb(0, 0, 0)" });
	});

	it("affiche le temps écoulé d'une tempo unique, sans son nom", () => {
		setup({
			observableExpressionsValues: {
				"trans-1": [{ label: "t1", value: 2500 }],
			},
		});
		expect(document.body.textContent).toContain("2.5s");
		expect(document.body.textContent).not.toContain("t1/2.5s");
	});

	it("affiche les temps écoulés de plusieurs tempos, préfixés par leur nom", () => {
		setup({
			observableExpressionsValues: {
				"trans-1": [
					{ label: "t1", value: 2500 },
					{ label: "t2", value: 0 },
				],
			},
		});
		expect(document.body.textContent).toContain("t1/2.5s, t2/0.0s");
	});

	it("n'affiche aucun temps écoulé hors simulation", () => {
		setup();
		expect(document.body.textContent).not.toMatch(/\ds/);
	});

	it("édite la réceptivité au double-clic puis dispatche la commande de mise à jour au blur", () => {
		const { updateNodeData } = setup({ expression: "I0" });
		fireEvent.doubleClick(document.querySelector(".grafcet-transition-node")!);
		const textarea = expressionTextarea();

		fireEvent.change(textarea, { target: { value: "I1" } });
		fireEvent.blur(textarea);

		expect(updateNodeData).toHaveBeenCalledWith("trans-1", {
			expression: "I1",
		});
	});

	describe("raccourcis des fronts", () => {
		function edit(expression: string) {
			const mocks = setup({ expression });
			fireEvent.doubleClick(
				document.querySelector(".grafcet-transition-node")!,
			);
			return mocks;
		}

		it.each([
			["ArrowUp", "a ET ↑b"],
			["ArrowDown", "a ET ↓b"],
		])("Alt+%s insère le symbole au curseur", (key, expected) => {
			edit("a ET b");
			const textarea = expressionTextarea();
			textarea.setSelectionRange(5, 5);

			const notPrevented = fireEvent.keyDown(textarea, { key, altKey: true });

			expect(notPrevented).toBe(false);
			expect(textarea.value).toBe(expected);
			expect(textarea.selectionStart).toBe(6);
		});

		it("remplace la sélection, et le texte obtenu est enregistré au blur", () => {
			const { updateNodeData } = edit("a ET b");
			const textarea = expressionTextarea();
			textarea.setSelectionRange(0, 6);

			fireEvent.keyDown(textarea, { key: "ArrowUp", altKey: true });
			fireEvent.change(textarea, { target: { value: "↑c" } });
			fireEvent.blur(textarea);

			expect(updateNodeData).toHaveBeenCalledWith("trans-1", {
				expression: "↑c",
			});
		});

		it.each([
			["sans Alt", { key: "ArrowUp" }],
			[
				"avec AltGr (Ctrl+Alt)",
				{ key: "ArrowUp", altKey: true, ctrlKey: true },
			],
			["avec Cmd", { key: "ArrowUp", altKey: true, metaKey: true }],
			["sur une autre flèche", { key: "ArrowLeft", altKey: true }],
		])("laisse la touche au navigateur %s", (_label, init) => {
			edit("a");
			expect(fireEvent.keyDown(expressionTextarea(), init)).toBe(true);
			expect(expressionTextarea().value).toBe("a");
		});

		it("n'insère rien hors édition", () => {
			setup({ expression: "a" });
			fireEvent.keyDown(expressionTextarea(), {
				key: "ArrowUp",
				altKey: true,
			});
			expect(expressionTextarea().value).toBe("a");
		});
	});

	describe("zone cliquable du texte", () => {
		function textZone(): HTMLElement {
			return document.querySelector(".transition_node__text") as HTMLElement;
		}

		it("au repos, la zone du texte est cliquable mais le conteneur de 230 px laisse passer les clics", () => {
			setup({ expression: "I0" });
			expect(textZone()).toHaveStyle({ pointerEvents: "auto" });
			expect(textZone()).toHaveStyle({ width: "fit-content" });
			expect(textZone().parentElement).toHaveStyle({ pointerEvents: "none" });
			expect(expressionTextarea()).toHaveStyle({ pointerEvents: "none" });
		});

		it("au repos, une réceptivité vide n'a aucune zone cliquable", () => {
			setup({ expression: "" });
			expect(textZone()).toHaveStyle({ pointerEvents: "none" });
		});

		it("pendant l'édition, la zone occupe toute la largeur et reste cliquable même vide", () => {
			setup({ expression: "" });
			fireEvent.doubleClick(
				document.querySelector(".grafcet-transition-node")!,
			);
			expect(textZone()).toHaveStyle({
				width: "100%",
				pointerEvents: "auto",
			});
			expect(expressionTextarea()).toHaveStyle({ pointerEvents: "all" });
		});

		it("le double-clic sur le texte démarre l'édition", () => {
			setup({ expression: "I0" });
			fireEvent.doubleClick(textZone());
			expect(expressionTextarea()).toHaveStyle({ pointerEvents: "all" });
		});

		it("le miroir caché reprend l'expression saisie", () => {
			setup({ expression: "I0 ET M1" });
			expect(textZone().querySelector("span")).toHaveTextContent("I0 ET M1");
			expect(textZone().querySelector("span")).toHaveAttribute(
				"aria-hidden",
				"true",
			);
		});
	});

	describe("height of the expression", () => {
		let scrollHeight = 0;
		beforeEach(() => {
			scrollHeight = 0;
			jest
				.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get")
				.mockImplementation(() => scrollHeight);
		});
		afterEach(() => jest.restoreAllMocks());

		it("fits the text once the page is shown, after being mounted while hidden", () => {
			const { showPage } = setup({ expression: "dcy", pageVisible: false });
			// A page that is not displayed has no layout: the text must not be collapsed.
			expect(expressionTextarea().style.height).not.toBe("0px");

			scrollHeight = 19;
			showPage();

			expect(expressionTextarea().style.height).toBe("19px");
		});

		it("sets the height to its content when the page is displayed", () => {
			scrollHeight = 38;
			setup({ expression: "dcy ET\nmarche" });

			expect(expressionTextarea().style.height).toBe("38px");
		});
	});
});
