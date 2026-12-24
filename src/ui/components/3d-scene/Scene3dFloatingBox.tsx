"use client";

import { ViewDisplayMode } from "@/ui/stores/project/view-display-mode.enum";
import {
	getScene3dFloatingFrame,
	setScene3dFloatingFrame,
} from "@/persistence/preferences.storage";
import { useT } from "@/ui/i18n/useT";
import FloatingBox from "@/ui/lib/boxes/FloatingBox";
import useFloatingFrame from "../view-display/useFloatingFrame";
import { useProjectStore } from "../projects/ProjectContext";
import InlineScene from "./InlineScene";
import Scene3dModeButtons, { useOtherScene3dModes } from "./Scene3dModeButtons";
import useInlineSceneLink from "./useInlineSceneLink";

const DEFAULT_WIDTH = 640;
const DEFAULT_HEIGHT = 480;
const MIN_WIDTH = 240;
const MIN_HEIGHT = 180;
/** Just under the toolbar. */
const TOP_OFFSET = 46;

/**
 * The 3D scene in a frame over the editors, which the user moves and resizes. It is linked to
 * the editor, and its WebGL context created, only while it is shown.
 */
export default function Scene3dFloatingBox() {
	const t = useT("scene3d.view");
	const visible = useProjectStore(
		(state) => state.ui.scene3dFloatingVisible && !!state.project?.scene3d,
	);
	const scene3dDisplayManager = useProjectStore(
		(state) => state.scene3dDisplayManager,
	);
	const link = useInlineSceneLink();
	const otherModes = useOtherScene3dModes(ViewDisplayMode.FLOATING_BOX);
	const frame = useFloatingFrame(
		visible,
		getScene3dFloatingFrame,
		setScene3dFloatingFrame,
	);

	if (!visible) return null;

	return (
		<FloatingBox
			title={t("title")}
			closeLabel={t("close")}
			{...frame}
			onClose={() => scene3dDisplayManager.close()}
			resizable
			width={DEFAULT_WIDTH}
			height={DEFAULT_HEIGHT}
			minWidth={MIN_WIDTH}
			minHeight={MIN_HEIGHT}
			top={TOP_OFFSET}
			actions={<Scene3dModeButtons modes={otherModes} sx={{ p: 0.25 }} />}
		>
			<InlineScene {...link} foldPanels />
		</FloatingBox>
	);
}
