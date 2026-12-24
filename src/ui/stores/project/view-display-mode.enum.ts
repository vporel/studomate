/**
 * Where a view of the simulation (3D scene, HMI) is shown: a panel on the right of the editors
 * (`SIDE_PANEL`), a tab of the editor (`PAGE`), a frame over the editors (`FLOATING_BOX`) or a tab
 * of the browser (`BROWSER_TAB`).
 */
export enum ViewDisplayMode {
	SIDE_PANEL = "side-panel",
	PAGE = "page",
	FLOATING_BOX = "floating-box",
	BROWSER_TAB = "browser-tab",
}
