/**
 * @jest-environment jsdom
 */
import { act, renderHook } from "@testing-library/react";
import { useReactFlow } from "@xyflow/react";
import { useGrafcetStore } from "@/ui/components/grafcet/context/GrafcetContext";
import { useGrafcetToolbarDnD } from "../toolbar/GrafcetToolbarDnDContext";
import { selectorImplementation } from "@tests/utils/store-mocks";
import { i18nWrapper } from "@tests/utils/i18n";
import useToolDragOverHandlers from "./useToolDragOverHandlers";
import { toast } from "react-toastify";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import { MACRO_EXPANSION_DRAG_MIME_TYPE } from "@/ui/drag-mime-types";

jest.mock("@/ui/components/grafcet/context/GrafcetContext");
jest.mock("@/ui/components/projects/useCanEditActivePage", () => ({
	__esModule: true,
	default: () => mockCanEdit,
}));
jest.mock("react-toastify", () => ({ toast: { error: jest.fn() } }));
let mockCanEdit = true;
jest.mock("../toolbar/GrafcetToolbarDnDContext", () => ({
	useGrafcetToolbarDnD: jest.fn(),
}));
jest.mock("@xyflow/react", () => ({
	useReactFlow: jest.fn(),
}));
jest.mock("./grafcet-nodes-definitions", () => ({
	GRAFCET_ELEMENTS_CONFIG: {
		step: {
			elementClass: {
				DEFAULT_DIMENSIONS: { width: 100, height: 60 },
				generateDefaultData: jest.fn((extraData) => ({
					generated: true,
					extraData,
				})),
			},
		},
		"macro-step": {
			elementClass: { DEFAULT_DIMENSIONS: { width: 40, height: 40 } },
		},
		comment: {
			elementClass: {
				DEFAULT_DIMENSIONS: { width: 150, height: 40 },
				generateDefaultData: jest.fn(() => ({ text: "Commentaire" })),
			},
		},
	},
}));

function fakeDragEvent(clientX: number, clientY: number) {
	return {
		preventDefault: jest.fn(),
		dataTransfer: { dropEffect: "", getData: () => "" },
		clientX,
		clientY,
		pageX: clientX + 1000,
		pageY: clientY + 1000,
	} as any;
}

describe("useToolDragOverHandlers", () => {
	const addNodes = jest.fn();
	const workflowManager = { addDroppedNode: addNodes };
	const screenToFlowPosition = jest.fn(({ x, y }) => ({ x, y }));

	afterEach(() => jest.clearAllMocks());

	function setup(
		draggedItem: { type: string; extraData?: unknown } | null,
		locale: "fr" | "en" | "es" = "fr",
	) {
		(useGrafcetStore as jest.Mock).mockImplementation(
			selectorImplementation({
				workflowManager,
				macroExpansions: { getPrograms: () => ({}) },
			}),
		);
		(useGrafcetToolbarDnD as jest.Mock).mockReturnValue({ draggedItem });
		(useReactFlow as jest.Mock).mockReturnValue({ screenToFlowPosition });
		return renderHook(() => useToolDragOverHandlers(), {
			wrapper: i18nWrapper(locale),
		});
	}

	it("marks the drag-over as a move and prevents default", () => {
		const { result } = setup({ type: "step" });
		const [handleToolDragOver] = result.current;
		const event = fakeDragEvent(0, 0);

		act(() => handleToolDragOver(event));

		expect(event.preventDefault).toHaveBeenCalled();
		expect(event.dataTransfer.dropEffect).toBe("move");
	});

	it("adds a node centered on the drop position", () => {
		const { result } = setup({ type: "step", extraData: { some: "data" } });
		const [, handleToolDrop] = result.current;
		const event = fakeDragEvent(150, 130);

		act(() => handleToolDrop(event));

		expect(event.preventDefault).toHaveBeenCalled();
		expect(addNodes).toHaveBeenCalledTimes(1);
		const [node] = addNodes.mock.calls[0];
		expect(node).toMatchObject({
			type: "step",
			position: { x: 100, y: 100 },
			data: { generated: true, extraData: { some: "data" } },
		});
		expect(node.id).toEqual(expect.any(String));
	});

	it("snaps the top-left corner of the dropped node to the 10px grid", () => {
		const { result } = setup({ type: "step" });
		const [, handleToolDrop] = result.current;

		// step is 100x60: raw top-left = (153 - 50, 137 - 30) = (103, 107)
		act(() => handleToolDrop(fakeDragEvent(153, 137)));
		// raw top-left = (155 - 50, 134 - 30) = (105, 104)
		act(() => handleToolDrop(fakeDragEvent(155, 134)));

		expect(addNodes.mock.calls[0][0].position).toEqual({ x: 100, y: 110 });
		expect(addNodes.mock.calls[1][0].position).toEqual({ x: 110, y: 100 });
	});

	it("does nothing when no tool is being dragged", () => {
		const { result } = setup(null);
		const [, handleToolDrop] = result.current;

		act(() => handleToolDrop(fakeDragEvent(0, 0)));

		expect(addNodes).not.toHaveBeenCalled();
	});

	it("writes a new comment in the interface language", () => {
		const { result } = setup({ type: "comment" }, "es");
		const [, handleToolDrop] = result.current;

		act(() => handleToolDrop(fakeDragEvent(0, 0)));

		expect(addNodes.mock.calls[0][0].data).toEqual({ text: "Comentario" });
	});
});

describe("useToolDragOverHandlers — expansion dragged from the explorer", () => {
	const expansion = (
		id: string,
		macroNumber: number,
		macros: Record<string, string> = {},
	) => buildMacroGrafcet({ id, macroNumber, macros, transitions: [] });
	const main = buildMacroGrafcet({
		id: "main",
		macros: { m: "linked" },
		transitions: [],
	});
	const container = expansion("container", 4, { m: "target" });
	const target = expansion("target", 3);
	const programs = {
		main,
		linked: expansion("linked", 1),
		orphan: expansion("orphan", 2),
		target,
		container,
	};

	afterEach(() => {
		mockCanEdit = true;
		jest.clearAllMocks();
	});

	function drop(expansionId: string, grafcet = main) {
		const addDroppedNode = jest.fn();
		(useGrafcetStore as jest.Mock).mockImplementation(
			selectorImplementation({
				workflowManager: { addDroppedNode, getGrafcet: () => grafcet },
				macroExpansions: { getPrograms: () => programs },
			}),
		);
		//A tool dragged earlier from the toolbar must not be dropped instead
		(useGrafcetToolbarDnD as jest.Mock).mockReturnValue({
			draggedItem: { type: "comment" },
		});
		(useReactFlow as jest.Mock).mockReturnValue({
			screenToFlowPosition: (p: { x: number; y: number }) => p,
		});
		const { result } = renderHook(() => useToolDragOverHandlers(), {
			wrapper: i18nWrapper("fr"),
		});
		const event = fakeDragEvent(120, 220);
		event.dataTransfer.getData = (type: string) =>
			type === MACRO_EXPANSION_DRAG_MIME_TYPE ? expansionId : "";
		act(() => result.current[1](event));
		return addDroppedNode;
	}

	it("places the macro-step of an unlinked expansion", () => {
		const addDroppedNode = drop("orphan");

		expect(addDroppedNode).toHaveBeenCalledWith(
			expect.objectContaining({
				type: "macro-step",
				data: { expansionId: "orphan" },
				position: { x: 100, y: 200 },
			}),
		);
		expect(toast.error).not.toHaveBeenCalled();
	});

	it.each([
		[
			"an expansion already linked",
			"linked",
			main,
			"M1 est déjà placée dans « main ». Une macro-étape n'est dessinée qu'une fois.",
		],
		[
			"an expansion dropped on itself",
			"orphan",
			programs.orphan,
			"M2 ne peut pas être placée ici : elle se contiendrait elle-même.",
		],
		[
			"an expansion dropped inside one it contains",
			"container",
			target,
			"M4 ne peut pas être placée ici : elle se contiendrait elle-même.",
		],
	])("refuses %s, saying why", (_label, expansionId, grafcet, message) => {
		const addDroppedNode = drop(expansionId, grafcet);

		expect(addDroppedNode).not.toHaveBeenCalled();
		expect(toast.error).toHaveBeenCalledWith(message);
	});

	it("says first that the grafcet cannot be edited", () => {
		mockCanEdit = false;

		const addDroppedNode = drop("linked");

		expect(addDroppedNode).not.toHaveBeenCalled();
		expect(toast.error).toHaveBeenCalledWith(
			"Ce grafcet n'est pas modifiable.",
		);
	});

	it("ignores an expansion the project no longer has", () => {
		expect(drop("gone")).not.toHaveBeenCalled();
		expect(toast.error).not.toHaveBeenCalled();
	});
});
