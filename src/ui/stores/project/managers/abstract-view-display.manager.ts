import { ViewDisplayMode } from "@/ui/stores/project/view-display-mode.enum";
import type {
	PageData,
	ProjectStoreGetFunction,
	ProjectStoreSetFunction,
	ProjectUiState,
} from "@/ui/stores/project/project.store.types";

/** Where a view can be shown, and where it is when the user has not chosen. */
export type ViewDisplayModes = {
	availableModes: readonly ViewDisplayMode[];
	defaultMode: ViewDisplayMode;
};

/** The mode the user chose when it is offered, the default one otherwise. */
export function resolveDisplayMode(
	chosen: ViewDisplayMode | null,
	{ availableModes, defaultMode }: ViewDisplayModes,
): ViewDisplayMode {
	return chosen && availableModes.includes(chosen) ? chosen : defaultMode;
}

/** UI flags telling that a frame of the editor shows a view. */
export type FrameFlag =
	| "scene3dSidePanelVisible"
	| "scene3dFloatingVisible"
	| "hmiSimulationFloatingVisible";

/** How a view is shown in a browser tab of its own. */
export type ViewBrowserTab = {
	/** False when the browser blocked the tab. */
	open(): boolean;
	close(): void;
	setShown(shown: boolean): void;
	/** `retry` shows the view in the tab again, from a click of the user. */
	notifyBlocked(retry: () => void): void;
};

/**
 * Shows a view in one place at a time: a frame over or beside the editors, a tab of the editor or
 * a browser tab. The mode last chosen is remembered and used wherever the view is opened.
 */
export default abstract class AbstractViewDisplayManager {
	/** The modes whose view is shown by a flag of the UI state rather than by a page. */
	protected abstract readonly frameFlags: Partial<
		Record<ViewDisplayMode, FrameFlag>
	>;
	protected abstract readonly pageData: PageData;
	protected abstract readonly modeKey: {
		[K in keyof ProjectUiState]: ProjectUiState[K] extends ViewDisplayMode
			? K
			: never;
	}[keyof ProjectUiState];

	constructor(
		protected readonly setStoreState: ProjectStoreSetFunction,
		protected readonly getStoreState: ProjectStoreGetFunction,
	) {}

	protected abstract get modes(): ViewDisplayModes;

	protected abstract rememberMode(mode: ViewDisplayMode): void;

	/** Absent for a view that cannot be shown in a browser tab. */
	protected get browserTab(): ViewBrowserTab | null {
		return null;
	}

	/** Called when the view appears in the editor in a mode that did not show it. */
	protected onShownInEditor(_mode: ViewDisplayMode): void {}

	get availableModes(): readonly ViewDisplayMode[] {
		return this.modes.availableModes;
	}

	/** Shows the view in the current mode. False when the browser blocked the browser tab. */
	open(): boolean {
		return this.display(this.getStoreState().ui[this.modeKey]);
	}

	/** Shows the view in `mode` and makes it the current mode. False when it could not be shown. */
	show(mode: ViewDisplayMode): boolean {
		if (!this.availableModes.includes(mode)) return false;
		if (!this.display(mode)) return false;
		this.rememberMode(mode);
		this.setStoreState((state) =>
			state.ui[this.modeKey] === mode
				? state
				: { ui: { ...state.ui, [this.modeKey]: mode } },
		);
		return true;
	}

	/** Brings the view of a browser tab back in the editor, in the first mode that shows it there. */
	dock(): void {
		const { defaultMode } = this.modes;
		const inEditor: ViewDisplayMode[] = this.availableModes.filter(
			(mode) => mode !== ViewDisplayMode.BROWSER_TAB,
		);
		const target = inEditor.includes(defaultMode) ? defaultMode : inEditor[0];
		if (target) this.show(target);
	}

	/** Removes the view from the editor, leaving its browser tab open. */
	closeInEditor(): void {
		this.hideInEditor();
	}

	/** Shows the view nowhere. */
	close(): void {
		this.hideInEditor();
		this.leaveBrowserTab();
	}

	protected pageIds(): string[] {
		return Object.values(this.getStoreState().pagesData)
			.filter((page) => page.type === this.pageData.type)
			.map((page) => page.id);
	}

	protected openViewPage(): void {
		const { pagesManager, pagesData } = this.getStoreState();
		const [existingId] = this.pageIds();
		pagesManager.openPage(existingId ? pagesData[existingId] : this.pageData);
	}

	/** Hides the view everywhere in the editor, except in `kept`. */
	protected hideInEditor(kept?: ViewDisplayMode): void {
		for (const mode of Object.keys(this.frameFlags) as ViewDisplayMode[]) {
			if (mode !== kept) this.setFrameVisible(this.frameFlags[mode]!, false);
		}
		if (kept !== ViewDisplayMode.PAGE) {
			const { pagesManager } = this.getStoreState();
			this.pageIds().forEach((id) => pagesManager.closePage(id));
		}
	}

	private display(mode: ViewDisplayMode): boolean {
		if (mode === ViewDisplayMode.BROWSER_TAB) {
			const tab = this.browserTab;
			if (!tab) return false;
			if (!tab.open()) {
				tab.notifyBlocked(() => this.show(mode));
				return false;
			}
			this.hideInEditor();
			tab.setShown(true);
			return true;
		}
		const flag = this.frameFlags[mode];
		const shownAlready = flag
			? this.getStoreState().ui[flag]
			: this.pageIds().length > 0;
		this.hideInEditor(mode);
		if (!shownAlready) {
			this.leaveBrowserTab();
			this.onShownInEditor(mode);
		}
		if (flag) this.setFrameVisible(flag, true);
		else this.openViewPage();
		return true;
	}

	private leaveBrowserTab(): void {
		this.browserTab?.close();
		this.browserTab?.setShown(false);
	}

	private setFrameVisible(flag: FrameFlag, visible: boolean): void {
		this.setStoreState((state) =>
			state.ui[flag] === visible
				? state
				: { ui: { ...state.ui, [flag]: visible } },
		);
	}
}
