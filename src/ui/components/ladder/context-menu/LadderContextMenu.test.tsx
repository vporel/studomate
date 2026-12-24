/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { i18nWrapper } from "@tests/utils/i18n";
import { createClipboardStore } from "@/ui/stores/shared/clipboard.store";
import { selectorImplementation } from "@tests/utils/store-mocks";
import mitt from "mitt";
import { act } from "react";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { useLadderContext, useLadderStore } from "../context/LadderContext";
import LadderContextMenu from "./LadderContextMenu";

jest.mock("@/ui/components/projects/ProjectContext");
jest.mock("../context/LadderContext", () => ({
	useLadderContext: jest.fn(),
	useLadderStore: jest.fn(),
}));

const ladderRenderContext = { programName: () => undefined };
jest.mock("@/ui/pdf/useLadderRenderContext", () => ({
	__esModule: true,
	default: () => ladderRenderContext,
}));

const exportProgramPdf = jest.fn().mockResolvedValue(undefined);
jest.mock("@/ui/pdf/program-pdf", () => ({
	exportProgramPdf: (...args: unknown[]) => exportProgramPdf(...args),
}));
jest.mock("@/ui/services/analytics", () => ({
	__esModule: true,
	default: jest.fn(),
}));

function setup(
	getAllElements: () => unknown[] = () => [{}],
	{
		editingEnabled = true,
		canExport = true,
		crossReference = true,
		element = { type: "pane" } as { type: string },
	} = {},
) {
	const ladder = { name: "Pompe", getAllElements };
	const events = mitt();
	(useLadderContext as jest.Mock).mockReturnValue({
		contextMenuEvents: events,
	});
	(useLadderStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({
			ladder,
			workflowManager: {
				getNodes: () => [],
				getEdges: () => [],
			},
			copyCutPasteManager: { pasteElements: jest.fn() },
		}),
	);
	(useProjectStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({
			clipboard: createClipboardStore(),
			mode: ProjectMode.DESIGN,
			editingEnabled,
			capabilities: { export: canExport, crossReference },
			project: { name: "Mon projet" },
			setCrossReferenceFilter: jest.fn(),
			setCrossReferenceResultVisible: jest.fn(),
		}),
	);
	render(
		<LadderContextMenu
			flowDimensions={{ width: 800, height: 600 }}
			sectionId="s1"
			handleDelete={jest.fn()}
		/>,
		{ wrapper: i18nWrapper() },
	);
	act(() => {
		events.emit("show", {
			sectionId: "s1",
			element,
			position: { x: 10, y: 10 },
			screenPosition: { x: 10, y: 10 },
		});
	});
	return { ladder };
}

afterEach(() => jest.clearAllMocks());

describe("LadderContextMenu — export", () => {
	it("exporte le ladder courant au clic sur 'Exporter'", async () => {
		const { ladder } = setup();

		fireEvent.click(screen.getByText("Exporter"));

		await waitFor(() =>
			expect(exportProgramPdf).toHaveBeenCalledWith(
				expect.objectContaining({
					config: { type: "ladder", program: ladder },
					filename: "Mon projet - Pompe",
					sectionTitle: "Ladder - Pompe",
					ladderContext: ladderRenderContext,
				}),
			),
		);
	});

	it("ne propose pas l'export quand le store ne sait pas exporter", () => {
		setup(undefined, { canExport: false });

		expect(screen.queryByText("Exporter")).not.toBeInTheDocument();
		expect(screen.getByText("Coller")).toBeInTheDocument();
	});

	it("n'ouvre pas de menu sur un projet en lecture seule sans export", () => {
		setup(undefined, { editingEnabled: false, canExport: false });

		expect(screen.queryByRole("menu")).not.toBeInTheDocument();
	});

	it("grise 'Exporter' quand le ladder n'a aucun élément", () => {
		setup(() => []);

		expect(screen.getByText("Exporter").closest("li")).toHaveClass(
			"Mui-disabled",
		);
	});
});

describe("LadderContextMenu: cross-references on a read-only project", () => {
	const contact = {
		id: "c1",
		type: "contact",
		data: { type: "NO", variable: "Dcy" },
	};

	it("offers only the cross-references on a contact", () => {
		setup(undefined, {
			editingEnabled: false,
			canExport: false,
			element: contact,
		});

		expect(screen.getByText("Références croisées")).toBeInTheDocument();
		expect(screen.queryByText("Supprimer")).not.toBeInTheDocument();
		expect(screen.queryByText("Copier")).not.toBeInTheDocument();
	});

	it("opens no menu when the project cannot show cross-references", () => {
		setup(undefined, {
			editingEnabled: false,
			canExport: false,
			crossReference: false,
			element: contact,
		});

		expect(screen.queryByRole("menu")).not.toBeInTheDocument();
	});

	it("opens no menu on a block that exposes no variable", () => {
		setup(undefined, {
			editingEnabled: false,
			canExport: false,
			element: {
				id: "b1",
				type: "block",
				data: { blockType: "compare", params: {} },
			} as never,
		});

		expect(screen.queryByRole("menu")).not.toBeInTheDocument();
	});
});
