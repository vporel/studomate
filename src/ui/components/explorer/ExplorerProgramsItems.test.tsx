/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { SimpleTreeView } from "@mui/x-tree-view/SimpleTreeView";
import { i18nWrapper } from "@tests/utils/i18n";
import { selectorImplementation } from "@tests/utils/store-mocks";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import Project from "@/schemas/project/project.schema";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import { useProjectStore } from "../projects/ProjectContext";
import ExplorerProgramsItems from "./ExplorerProgramsItems";
import { MACRO_EXPANSION_DRAG_MIME_TYPE } from "@/ui/drag-mime-types";

jest.mock("../projects/ProjectContext");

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
	return render(
		<SimpleTreeView>
			<ExplorerProgramsItems styles={{}} onContextMenu={jest.fn()} />
		</SimpleTreeView>,
		{ wrapper: i18nWrapper() },
	);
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
