/**
 * @jest-environment jsdom
 */
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import { fireEvent, screen } from "@testing-library/react";
import { installMemoryLocalStorage } from "@tests/utils/local-storage-stub";
import { renderWithI18n } from "@tests/utils/i18n";
import { selectorImplementation } from "@tests/utils/store-mocks";
import HmiSimulationFloatingBox from "./HmiSimulationFloatingBox";

jest.mock("@/ui/components/projects/ProjectContext");
jest.mock("./HmiSimulationPageView", () => ({
	__esModule: true,
	default: () => <div>hmi-simulation-view</div>,
}));

const close = jest.fn();
const show = jest.fn();

function setup({ visible = true, mode = ProjectMode.SIMULATION } = {}) {
	(useProjectStore as jest.Mock).mockImplementation(
		selectorImplementation({
			ui: { hmiSimulationFloatingVisible: visible },
			mode,
			hmiSimulationDisplayManager: {
				close,
				show,
				availableModes: ["page", "floating-box"],
			},
		}),
	);
	return renderWithI18n(<HmiSimulationFloatingBox />);
}

describe("HmiSimulationFloatingBox", () => {
	let restoreLocalStorage: () => void;

	beforeEach(() => {
		({ restore: restoreLocalStorage } = installMemoryLocalStorage());
	});

	afterEach(() => {
		restoreLocalStorage();
		jest.clearAllMocks();
	});

	it.each([
		["the box is hidden", { visible: false }],
		["out of simulation", { mode: ProjectMode.DESIGN }],
	])("shows nothing when %s", (_label, options) => {
		setup(options);
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});

	it("shows the simulation, with a button back to the page", () => {
		setup();
		expect(
			screen.getByRole("dialog", { name: "Simulation HMI" }),
		).toHaveTextContent("hmi-simulation-view");

		fireEvent.click(
			screen.getByRole("button", { name: "Afficher dans une page" }),
		);
		expect(show).toHaveBeenCalledWith("page");
	});

	it("closes through the display manager", () => {
		setup();
		fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
		expect(close).toHaveBeenCalled();
	});
});
