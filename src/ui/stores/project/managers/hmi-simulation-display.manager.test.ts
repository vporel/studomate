import { ViewDisplayMode } from "@/ui/stores/project/view-display-mode.enum";
import { HMI_SIMULATION_PAGE_DATA } from "@/ui/stores/project/pages-data";
import type {
	ProjectStoreGetFunction,
	ProjectStoreSetFunction,
	ProjectStoreState,
} from "@/ui/stores/project/project.store.types";
import HmiSimulationDisplayManager, {
	resolveHmiSimulationDisplayMode,
} from "./hmi-simulation-display.manager";

function createHarness({
	mode = ViewDisplayMode.PAGE as ViewDisplayMode,
	floatingVisible = false,
	pageOpen = false,
	tabOpens = true,
} = {}) {
	const link = { open: jest.fn(() => tabOpens), close: jest.fn() };
	const hmiSimulationOpenBlocked = jest.fn();
	const pagesManager = { openPage: jest.fn(), closePage: jest.fn() };
	let state = {
		ui: {
			hmiSimulationFloatingVisible: floatingVisible,
			hmiSimulationDisplayMode: mode,
		},
		pagesData: pageOpen
			? { [HMI_SIMULATION_PAGE_DATA.id]: HMI_SIMULATION_PAGE_DATA }
			: {},
		pagesManager,
		hmiSimulationLinkManager: link,
	} as unknown as ProjectStoreState;
	const set: ProjectStoreSetFunction = (partial) => {
		const next = typeof partial === "function" ? partial(state) : partial;
		state = { ...state, ...next };
	};
	const get: ProjectStoreGetFunction = () => state;
	const env = {
		preferences: {
			getHmiSimulationDisplayMode: jest.fn(() => null),
			setHmiSimulationDisplayMode: jest.fn(),
		},
		hmiSimulationDisplay: {
			availableModes: [
				ViewDisplayMode.PAGE,
				ViewDisplayMode.FLOATING_BOX,
				ViewDisplayMode.BROWSER_TAB,
			],
			defaultMode: ViewDisplayMode.PAGE,
		},
		simulationNotifier: { hmiSimulationOpenBlocked },
	};
	return {
		manager: new HmiSimulationDisplayManager(set, get, env as never),
		env,
		pagesManager,
		link,
		hmiSimulationOpenBlocked,
		ui: () => state.ui,
	};
}

describe("HmiSimulationDisplayManager", () => {
	it("uses the default mode until the user chose one", () => {
		const { env } = createHarness();
		expect(resolveHmiSimulationDisplayMode(env as never)).toBe(
			ViewDisplayMode.PAGE,
		);
	});

	it("opens a page in the page mode", () => {
		const { manager, pagesManager, ui } = createHarness();

		expect(manager.open()).toBe(true);

		expect(pagesManager.openPage).toHaveBeenCalledWith(
			HMI_SIMULATION_PAGE_DATA,
		);
		expect(ui().hmiSimulationFloatingVisible).toBe(false);
	});

	it("replaces the page by the floating box and remembers the mode", () => {
		const { manager, env, pagesManager, ui } = createHarness({
			pageOpen: true,
		});

		expect(manager.show(ViewDisplayMode.FLOATING_BOX)).toBe(true);

		expect(pagesManager.closePage).toHaveBeenCalledWith(
			HMI_SIMULATION_PAGE_DATA.id,
		);
		expect(ui().hmiSimulationFloatingVisible).toBe(true);
		expect(ui().hmiSimulationDisplayMode).toBe(ViewDisplayMode.FLOATING_BOX);
		expect(env.preferences.setHmiSimulationDisplayMode).toHaveBeenCalledWith(
			ViewDisplayMode.FLOATING_BOX,
		);
	});

	it("leaves the editor for the browser tab", () => {
		const { manager, link, ui } = createHarness({ floatingVisible: true });

		expect(manager.show(ViewDisplayMode.BROWSER_TAB)).toBe(true);

		expect(link.open).toHaveBeenCalled();
		expect(ui().hmiSimulationFloatingVisible).toBe(false);
	});

	it("offers to retry when the browser blocks the tab", () => {
		const { manager, env, hmiSimulationOpenBlocked } = createHarness({
			tabOpens: false,
		});

		expect(manager.show(ViewDisplayMode.BROWSER_TAB)).toBe(false);

		expect(hmiSimulationOpenBlocked).toHaveBeenCalled();
		expect(env.preferences.setHmiSimulationDisplayMode).not.toHaveBeenCalled();
	});

	it("keeps the browser tab open when only the editor's view is removed", () => {
		const { manager, link } = createHarness();

		manager.closeInEditor();

		expect(link.close).not.toHaveBeenCalled();
	});

	it("closes both the page and the floating box", () => {
		const { manager, pagesManager, ui } = createHarness({
			floatingVisible: true,
			pageOpen: true,
		});

		manager.close();

		expect(ui().hmiSimulationFloatingVisible).toBe(false);
		expect(pagesManager.closePage).toHaveBeenCalledWith(
			HMI_SIMULATION_PAGE_DATA.id,
		);
	});
});
