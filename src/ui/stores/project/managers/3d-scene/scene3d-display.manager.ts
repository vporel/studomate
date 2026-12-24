import AbstractViewDisplayManager, {
	resolveDisplayMode,
	type ViewBrowserTab,
} from "@/ui/stores/project/managers/abstract-view-display.manager";
import { ViewDisplayMode } from "@/ui/stores/project/view-display-mode.enum";
import type { ProjectStoreEnvironment } from "@/ui/stores/project/environment/project-store-environment";
import { SCENE3D_VIEW_PAGE_DATA } from "@/ui/stores/project/pages-data";
import type {
	ProjectStoreGetFunction,
	ProjectStoreSetFunction,
	ProjectStoreState,
} from "@/ui/stores/project/project.store.types";

/** What `Scene3dDisplayManager` needs from the environment. */
export type Scene3dDisplayManagerEnvironment = Pick<
	ProjectStoreEnvironment,
	"analytics" | "preferences" | "simulationNotifier" | "scene3dDisplay"
>;

/**
 * The mode in which the scene is shown right now, `null` when it is shown nowhere. A page of the
 * scene in the background shows nothing: its scene is only mounted while the page is active.
 */
export function selectScene3dShownMode(
	state: Pick<ProjectStoreState, "ui" | "pagesData" | "activePageId">,
): ViewDisplayMode | null {
	if (state.ui.scene3dSidePanelVisible) return ViewDisplayMode.SIDE_PANEL;
	if (state.ui.scene3dFloatingVisible) return ViewDisplayMode.FLOATING_BOX;
	if (
		state.activePageId &&
		state.pagesData[state.activePageId]?.type === "scene3d-view"
	)
		return ViewDisplayMode.PAGE;
	return state.ui.scene3dBrowserTabOpen ? ViewDisplayMode.BROWSER_TAB : null;
}

/**
 * The mode the user chose when the environment offers it, the environment's default otherwise.
 */
export function resolveScene3dDisplayMode(
	env: Pick<ProjectStoreEnvironment, "preferences" | "scene3dDisplay">,
): ViewDisplayMode {
	return resolveDisplayMode(
		env.preferences.getScene3dDisplayMode(),
		env.scene3dDisplay,
	);
}

/**
 * Where the 3D scene is shown, see `AbstractViewDisplayManager`. The environment tells which modes
 * exist.
 */
export default class Scene3dDisplayManager extends AbstractViewDisplayManager {
	protected readonly frameFlags = {
		[ViewDisplayMode.SIDE_PANEL]: "scene3dSidePanelVisible",
		[ViewDisplayMode.FLOATING_BOX]: "scene3dFloatingVisible",
	} as const;
	protected readonly pageData = SCENE3D_VIEW_PAGE_DATA;
	protected readonly modeKey = "scene3dDisplayMode";

	constructor(
		setStoreState: ProjectStoreSetFunction,
		getStoreState: ProjectStoreGetFunction,
		private readonly env: Scene3dDisplayManagerEnvironment,
	) {
		super(setStoreState, getStoreState);
	}

	protected get modes() {
		return this.env.scene3dDisplay;
	}

	protected rememberMode(mode: ViewDisplayMode): void {
		this.env.preferences.setScene3dDisplayMode(mode);
	}

	protected get browserTab(): ViewBrowserTab {
		const { scene3dLinkManager } = this.getStoreState();
		return {
			open: () => scene3dLinkManager.open(),
			close: () => scene3dLinkManager.close(),
			setShown: (shown) => this.setBrowserTabOpen(shown),
			notifyBlocked: (retry) =>
				this.env.simulationNotifier.scene3dOpenBlocked(retry),
		};
	}

	protected onShownInEditor(mode: ViewDisplayMode): void {
		this.env.analytics.trackEvent("scene-opened", {
			scene: this.getStoreState().project?.scene3d?.sceneId,
			mode,
		});
	}

	/**
	 * Closes the scene when it is shown, brings its page forward when it is in the background,
	 * shows it in the current mode otherwise.
	 */
	toggle(): void {
		if (selectScene3dShownMode(this.getStoreState())) this.close();
		else if (this.pageIds().length > 0) this.openViewPage();
		else this.open();
	}

	/** To call when the browser tab of the scene starts or stops answering. */
	onBrowserTabConnectionChange(connected: boolean): void {
		this.setBrowserTabOpen(connected);
	}

	/** To call when the scene or the name of the project changed. */
	onSceneChanged(): void {
		const { project, scene3dLinkManager } = this.getStoreState();
		if (!project?.scene3d) {
			this.hideInEditor();
			this.setBrowserTabOpen(false);
		}
		scene3dLinkManager.onSceneChanged();
	}

	private setBrowserTabOpen(open: boolean): void {
		this.setStoreState((state) =>
			state.ui.scene3dBrowserTabOpen === open
				? state
				: { ui: { ...state.ui, scene3dBrowserTabOpen: open } },
		);
	}
}
