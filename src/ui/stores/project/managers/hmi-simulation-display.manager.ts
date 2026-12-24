import type { ProjectStoreEnvironment } from "@/ui/stores/project/environment/project-store-environment";
import { ViewDisplayMode } from "@/ui/stores/project/view-display-mode.enum";
import { HMI_SIMULATION_PAGE_DATA } from "@/ui/stores/project/pages-data";
import type {
	ProjectStoreGetFunction,
	ProjectStoreSetFunction,
} from "@/ui/stores/project/project.store.types";
import AbstractViewDisplayManager, {
	resolveDisplayMode,
	type ViewBrowserTab,
} from "./abstract-view-display.manager";

/** What `HmiSimulationDisplayManager` needs from the environment. */
export type HmiSimulationDisplayManagerEnvironment = Pick<
	ProjectStoreEnvironment,
	"preferences" | "hmiSimulationDisplay" | "simulationNotifier"
>;

export function resolveHmiSimulationDisplayMode(
	env: HmiSimulationDisplayManagerEnvironment,
): ViewDisplayMode {
	return resolveDisplayMode(
		env.preferences.getHmiSimulationDisplayMode(),
		env.hmiSimulationDisplay,
	);
}

/** Where the HMI simulation is shown, see `AbstractViewDisplayManager`. */
export default class HmiSimulationDisplayManager extends AbstractViewDisplayManager {
	protected readonly frameFlags = {
		[ViewDisplayMode.FLOATING_BOX]: "hmiSimulationFloatingVisible",
	} as const;
	protected readonly pageData = HMI_SIMULATION_PAGE_DATA;
	protected readonly modeKey = "hmiSimulationDisplayMode";

	constructor(
		setStoreState: ProjectStoreSetFunction,
		getStoreState: ProjectStoreGetFunction,
		private readonly env: HmiSimulationDisplayManagerEnvironment,
	) {
		super(setStoreState, getStoreState);
	}

	protected get modes() {
		return this.env.hmiSimulationDisplay;
	}

	protected get browserTab(): ViewBrowserTab | null {
		const link = this.getStoreState().hmiSimulationLinkManager;
		if (!link) return null;
		return {
			open: () => link.open(),
			close: () => link.close(),
			//Nothing in the editor depends on the tab being open
			setShown: () => {},
			notifyBlocked: (retry) =>
				this.env.simulationNotifier.hmiSimulationOpenBlocked(retry),
		};
	}

	protected rememberMode(mode: ViewDisplayMode): void {
		this.env.preferences.setHmiSimulationDisplayMode(mode);
	}
}
