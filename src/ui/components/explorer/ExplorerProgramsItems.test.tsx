/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { SimpleTreeView } from "@mui/x-tree-view/SimpleTreeView";
import { i18nWrapper } from "@tests/utils/i18n";
import { selectorImplementation } from "@tests/utils/store-mocks";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import { treeItemClasses } from "@mui/x-tree-view/TreeItem";
import Project from "@/schemas/project/project.schema";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import { useProjectStore } from "../projects/ProjectContext";
import ExplorerProgramsItems from "./ExplorerProgramsItems";
import useExplorerExpansion from "./useExplorerExpansion";
import { MACRO_EXPANSION_DRAG_MIME_TYPE } from "@/ui/drag-mime-types";

jest.mock("../projects/ProjectContext");

const Tree = () => {
	const { expandedItems, onExpandedItemsChange } = useExplorerExpansion();
	return (
		<SimpleTreeView
			expandedItems={expandedItems}
			onExpandedItemsChange={onExpandedItemsChange}
		>
			<ExplorerProgramsItems styles={{}} onContextMenu={jest.fn()} />
		</SimpleTreeView>
	);
};

function setup(project: Project, overrides: object = {}) {
	(useProjectStore as jest.Mock).mockImplementation(
		selectorImplementation({
			project,
			mode: ProjectMode.DESIGN,
			grafcetsManager: {},
			laddersManager: {},
			pagesManager: {},
			...overrides,
		}),
	);
	return render(<Tree />, { wrapper: i18nWrapper() });
}

describe("ExplorerProgramsItems", () => {
	it("shows a badge only on programs whose analyser is disabled", () => {
		const project = new Project("p1", "P", "");
		const excluded = new Grafcet("g1", "Illustratif");
		excluded.excludedFromExecution = true;
		project.addProgram(excluded);
		project.addProgram(new Grafcet("g2", "Exécuté"));

		setup(project);

		expect(screen.getAllByText("Non exécuté")).toHaveLength(1);
		expect(
			screen.getByText("Illustratif").closest("li")!.textContent,
		).toContain("Non exécuté");
	});

	it("shows no badge when every program is executed", () => {
		const project = new Project("p1", "P", "");
		project.addProgram(new Grafcet("g1", "G1"));

		setup(project);

		expect(screen.queryByText("Non exécuté")).not.toBeInTheDocument();
	});
});

describe("ExplorerProgramsItems — macro expansions", () => {
	const buildProject = () => {
		const project = new Project("p1", "P", "");
		project.addProgram(new Grafcet("g1", "Standard"));
		project.createMacroExpansion();
		return project;
	};
	const itemOf = (name: string) => screen.getByText(name).closest("li")!;

	it("lets an expansion be dragged, not an ordinary grafcet", () => {
		setup(buildProject());
		const setData = jest.fn();

		fireEvent.dragStart(itemOf("Expansion_M1"), {
			dataTransfer: { setData },
		});

		expect(setData).toHaveBeenCalledWith(
			MACRO_EXPANSION_DRAG_MIME_TYPE,
			expect.any(String),
		);
		expect(itemOf("Standard")).not.toHaveAttribute("draggable", "true");
	});

	it("keeps it draggable in a project that cannot be edited", () => {
		setup(buildProject(), { editingEnabled: false });

		expect(itemOf("Expansion_M1")).toHaveAttribute("draggable", "true");
	});

	it("cannot be dragged during a simulation", () => {
		setup(buildProject(), { mode: ProjectMode.SIMULATION });

		expect(itemOf("Expansion_M1")).not.toHaveAttribute("draggable", "true");
	});
});

describe("ExplorerProgramsItems — collapsing macro expansions", () => {
	//Standard > Expansion_M1 (the macro-step is what links an expansion to its owner)
	const buildProject = () => {
		const project = new Project("p1", "P", "");
		const owner = new Grafcet("g1", "Standard");
		project.addProgram(owner);
		const expansion = project.createMacroExpansion();
		owner.addElements([
			{
				type: "macro-step",
				id: "m1",
				data: { expansionId: expansion.id },
				position: { x: 0, y: 0 },
			},
		]);
		return project;
	};
	const itemOf = (name: string) => screen.getByText(name).closest("li")!;
	const chevronOf = (name: string) =>
		itemOf(name).querySelector(`.${treeItemClasses.iconContainer}`)!;
	const openPage = jest.fn();
	const renderTree = () =>
		setup(buildProject(), { pagesManager: { openPage } });

	beforeEach(() => openPage.mockClear());

	it("nests an expansion under its owner, expanded by default", () => {
		renderTree();

		expect(itemOf("Standard")).toHaveAttribute("aria-expanded", "true");
		expect(itemOf("Standard")).toContainElement(itemOf("Expansion_M1"));
	});

	it("collapses from the chevron without opening the grafcet", () => {
		renderTree();

		fireEvent.click(chevronOf("Standard"));

		expect(itemOf("Standard")).toHaveAttribute("aria-expanded", "false");
		expect(openPage).not.toHaveBeenCalled();
	});

	it("opens the grafcet from its name without collapsing it", () => {
		renderTree();

		fireEvent.click(screen.getByText("Standard"));

		expect(itemOf("Standard")).toHaveAttribute("aria-expanded", "true");
		expect(openPage).toHaveBeenCalledTimes(1);
		expect(openPage).toHaveBeenCalledWith(
			expect.objectContaining({ id: "g1" }),
		);
	});

	it("opens a program without expansions from anywhere on its row", () => {
		renderTree();

		fireEvent.click(chevronOf("Expansion_M1"));

		expect(openPage).toHaveBeenCalledTimes(1);
	});

	it("opens only the expansion when it is clicked", () => {
		renderTree();

		fireEvent.click(screen.getByText("Expansion_M1"));

		expect(openPage).toHaveBeenCalledTimes(1);
		expect(openPage).toHaveBeenCalledWith(
			expect.objectContaining({ title: "Expansion_M1" }),
		);
	});

	it("does not let the owner overwrite the data of a dragged expansion", () => {
		const project = buildProject();
		setup(project);
		const setData = jest.fn();

		fireEvent.dragStart(itemOf("Expansion_M1"), { dataTransfer: { setData } });

		expect(setData).toHaveBeenCalledTimes(1);
	});
});
