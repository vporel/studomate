/**
 * @jest-environment jsdom
 */
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { i18nWrapper } from "@tests/utils/i18n";
import { createClipboardStore } from "@/ui/stores/shared/clipboard.store";
import { selectorImplementation } from "@tests/utils/store-mocks";
import mitt from "mitt";
import { act } from "react";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import { useGrafcetContext, useGrafcetStore } from "../context/GrafcetContext";
import StepBuilder from "@/schemas/grafcet/builders/step.builder";
import { toast } from "react-toastify";
import GrafcetContextMenu from "./GrafcetContextMenu";

jest.mock("@/ui/components/projects/ProjectContext");
jest.mock("../context/GrafcetContext");
jest.mock("react-toastify", () => ({ toast: { error: jest.fn() } }));

const exportProgramPdf = jest.fn().mockResolvedValue(undefined);
jest.mock("@/ui/pdf/program-pdf", () => ({
	exportProgramPdf: (...args: unknown[]) => exportProgramPdf(...args),
}));
jest.mock("@/ui/services/analytics", () => ({
	__esModule: true,
	default: jest.fn(),
}));

const grafcet = new Grafcet("g1", "Feu tricolore");
const resizePage = jest.fn();

function setup({
	editingEnabled = true,
	mode = ProjectMode.DESIGN,
	canExport = true,
	element = { type: "pane" } as { type: string },
	pageResizable = true,
	crossReference = false,
	forcedVariables = undefined as Record<string, unknown> | undefined,
} = {}) {
	const events = mitt();
	(useGrafcetContext as jest.Mock).mockReturnValue({
		contextMenuEvents: events,
	});
	(useGrafcetStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({
			viewManager: { getNodes: () => [{ id: "n1" }], getEdges: () => [] },
			workflowManager: { resizePage },
			copyCutPasteManager: { pasteElements: jest.fn() },
			grafcet,
			macroExpansions: { getPrograms: () => ({}) },
		}),
	);
	(useProjectStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({
			clipboard: createClipboardStore(),
			mode,
			editingEnabled,
			capabilities: { export: canExport, crossReference },
			simulationManager: null,
			forcedVariables,
			project: { name: "Mon projet" },
		}),
	);
	render(
		<GrafcetContextMenu
			flowDimensions={{ width: 800, height: 600 }}
			pageResizable={pageResizable}
		/>,
		{ wrapper: i18nWrapper() },
	);
	act(() => {
		events.emit("show", {
			element,
			position: { x: 10, y: 10 },
			screenPosition: { x: 10, y: 10 },
		});
	});
}

afterEach(() => jest.clearAllMocks());

describe("GrafcetContextMenu — export", () => {
	it("exporte le grafcet courant au clic sur 'Exporter'", async () => {
		setup();

		fireEvent.click(screen.getByText("Exporter"));

		await waitFor(() =>
			expect(exportProgramPdf).toHaveBeenCalledWith(
				expect.objectContaining({
					config: { type: "grafcet", program: grafcet },
					filename: "Mon projet - Feu tricolore",
					sectionTitle: "GRAFCET - Feu tricolore",
				}),
			),
		);
	});

	it("ne propose pas l'export quand le store ne sait pas exporter", () => {
		setup({ canExport: false });

		expect(screen.queryByText("Exporter")).not.toBeInTheDocument();
		expect(screen.getByText("Coller")).toBeInTheDocument();
	});

	it("n'ouvre pas de menu sur un projet en lecture seule sans export", () => {
		setup({ editingEnabled: false, canExport: false });

		expect(screen.queryByRole("menu")).not.toBeInTheDocument();
	});

	it("ne propose que l'export sur un projet en lecture seule", () => {
		setup({ editingEnabled: false });

		expect(screen.getByText("Exporter")).toBeInTheDocument();
	});

	it("n'ouvre pas de menu sur un élément d'un projet en lecture seule", () => {
		setup({
			editingEnabled: false,
			element: { type: "transition", id: "t1", data: {} } as never,
		});

		expect(screen.queryByRole("menu")).not.toBeInTheDocument();
	});
});

describe("GrafcetContextMenu: page size", () => {
	beforeEach(() => grafcet.setPageSize({ width: 1000, height: 1200 }));
	afterEach(() => {
		grafcet.pageSize = undefined;
		grafcet.steps = {};
	});

	const resetItem = () =>
		screen.queryByText("Revenir au format A4")?.closest('[role="menuitem"]');

	it("brings an enlarged page back to A4", () => {
		setup();

		expect(resetItem()).not.toHaveAttribute("aria-disabled", "true");
		fireEvent.click(resetItem()!);

		expect(resizePage).toHaveBeenCalledWith({
			size: { width: 794, height: 1123 },
			offset: { x: 0, y: 0 },
		});
		expect(toast.error).not.toHaveBeenCalled();
	});

	it("explains, without resizing, that the content does not fit in A4", () => {
		//From one side of the page to the other: wider than A4 wherever it moves
		grafcet.steps = {
			s1: new StepBuilder().id("s1").number(1).position(10, 10).build(),
			s2: new StepBuilder().id("s2").number(2).position(900, 10).build(),
		};
		setup();

		expect(resetItem()).not.toHaveAttribute("aria-disabled", "true");
		fireEvent.click(resetItem()!);

		expect(resizePage).not.toHaveBeenCalled();
		expect(toast.error).toHaveBeenCalledWith(
			"Le contenu dépasse le format A4 : rapprochez les éléments avant de revenir à ce format.",
		);
	});

	it("greys the reset out on a page that is already A4", () => {
		grafcet.pageSize = undefined;
		setup();

		expect(resetItem()).toHaveAttribute("aria-disabled", "true");
	});

	it("greys the reset out on a read-only project", () => {
		setup({ editingEnabled: false });

		expect(resetItem()).toHaveAttribute("aria-disabled", "true");
	});

	it("leaves the reset out when the page cannot be resized", () => {
		setup({ pageResizable: false });

		expect(resetItem()).toBeUndefined();
		expect(screen.getByText("Coller")).toBeInTheDocument();
	});
});

describe("GrafcetContextMenu: cross-references", () => {
	const step = { id: "s1", type: "step", data: { number: 1 } };

	beforeAll(() => {
		grafcet.steps["s1"] = new StepBuilder().id("s1").number(1).build();
	});
	afterAll(() => {
		delete grafcet.steps["s1"];
	});

	it("offers only the cross-references on a step of a read-only project", () => {
		setup({ editingEnabled: false, crossReference: true, element: step });

		expect(screen.getByText("Références croisées")).toBeInTheDocument();
		expect(screen.queryByText("Ajouter une action")).not.toBeInTheDocument();
		expect(screen.queryByText("Supprimer")).not.toBeInTheDocument();
	});

	it("offers them after the forcing items in simulation", () => {
		setup({
			mode: ProjectMode.SIMULATION,
			editingEnabled: false,
			crossReference: true,
			element: step,
			forcedVariables: {},
		});

		expect(screen.getByText("Forcer active")).toBeInTheDocument();
		expect(screen.getByText("Références croisées")).toBeInTheDocument();
	});

	it("opens no menu on a read-only project that cannot show cross-references", () => {
		setup({ editingEnabled: false, crossReference: false, element: step });

		expect(screen.queryByRole("menu")).not.toBeInTheDocument();
	});

	it("still opens no menu on a transition of a read-only project", () => {
		setup({
			editingEnabled: false,
			crossReference: true,
			element: { type: "transition", id: "t1", data: {} } as never,
		});

		expect(screen.queryByRole("menu")).not.toBeInTheDocument();
	});
});
