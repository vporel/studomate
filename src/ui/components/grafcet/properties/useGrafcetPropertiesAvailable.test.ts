/**
 * @jest-environment jsdom
 */
import { renderHook } from "@testing-library/react";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import { selectorImplementation } from "@tests/utils/store-mocks";
import useGrafcetPropertiesAvailable from "./useGrafcetPropertiesAvailable";

jest.mock("@/ui/components/projects/ProjectContext");

function available({
	mode = ProjectMode.DESIGN,
	editingEnabled = true,
	locked = false,
	scene3dSidePanelVisible = false,
	watchTablesVisible = false,
} = {}) {
	(useProjectStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({
			mode,
			editingEnabled,
			pagesData: { g1: { id: "g1", type: "grafcet", locked } },
			ui: { scene3dSidePanelVisible, watchTablesVisible },
			project: { scene3d: {} },
		}),
	);
	return renderHook(() => useGrafcetPropertiesAvailable("g1")).result.current;
}

describe("useGrafcetPropertiesAvailable", () => {
	it("is available on an editable grafcet in design mode", () => {
		expect(available()).toBe(true);
	});

	it.each([
		["during the simulation", { mode: ProjectMode.SIMULATION }],
		["on a project opened read-only", { editingEnabled: false }],
		["on a locked page", { locked: true }],
		[
			"next to the 3D scene in the side panel",
			{ scene3dSidePanelVisible: true },
		],
	])("is unavailable %s", (_, state) => {
		expect(available(state)).toBe(false);
	});

	it("stays available in design mode while the watch tables are set to show, as they only show in simulation", () => {
		expect(available({ watchTablesVisible: true })).toBe(true);
	});
});
