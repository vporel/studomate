/**
 * @jest-environment jsdom
 */
import { AppContextProvider } from "@/ui/components/AppContext";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithI18n } from "@tests/utils/i18n";
import { installMemoryLocalStorage } from "@tests/utils/local-storage-stub";
import { selectorImplementation } from "@tests/utils/store-mocks";
import { useGrafcetStore } from "../context/GrafcetContext";
import GrafcetPropertiesTool from "./GrafcetPropertiesTool";

jest.mock("../context/GrafcetContext");
jest.mock("@/ui/components/projects/ProjectContext");

let restoreLocalStorage: () => void;

beforeEach(() => {
	({ restore: restoreLocalStorage } = installMemoryLocalStorage());
	(useGrafcetStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({ grafcet: { id: "g1" } }),
	);
});

afterEach(() => restoreLocalStorage());

function setup(mode = ProjectMode.DESIGN) {
	(useProjectStore as unknown as jest.Mock).mockImplementation(
		selectorImplementation({
			mode,
			editingEnabled: true,
			ui: { scene3dSidePanelVisible: false, watchTablesVisible: false },
		}),
	);
	renderWithI18n(
		<AppContextProvider>
			<GrafcetPropertiesTool />
		</AppContextProvider>,
	);
	return screen.getByRole("button", { name: "Propriétés" });
}

describe("GrafcetPropertiesTool", () => {
	it("is pressed while the panel is shown, and toggles it", () => {
		const tool = setup();
		expect(tool).toHaveAttribute("aria-pressed", "true");

		fireEvent.click(tool);
		expect(tool).toHaveAttribute("aria-pressed", "false");

		fireEvent.click(tool);
		expect(tool).toHaveAttribute("aria-pressed", "true");
	});

	it("is disabled while the panel cannot be shown", () => {
		const tool = setup(ProjectMode.SIMULATION);

		expect(tool).toHaveAttribute("aria-disabled", "true");
		expect(tool).toHaveAttribute("aria-pressed", "false");
	});
});
