"use client";

import {
	HMI_CANVAS_HEIGHT,
	HMI_CANVAS_WIDTH,
} from "@/schemas/hmi/hmi-page.schema";
import {
	getHmiSimulationFloatingFrame,
	setHmiSimulationFloatingFrame,
} from "@/persistence/preferences.storage";
import useFloatingFrame from "@/ui/components/view-display/useFloatingFrame";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { useT } from "@/ui/i18n/useT";
import FloatingBox from "@/ui/lib/boxes/FloatingBox";
import { ViewDisplayMode } from "@/ui/stores/project/view-display-mode.enum";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import HmiSimulationModeButtons from "./HmiSimulationModeButtons";
import HmiSimulationPageView from "./HmiSimulationPageView";

/** What surrounds the canvas: its margins, the zoom toolbar and the title bar of the box. */
const HORIZONTAL_CHROME = 48;
const VERTICAL_CHROME = 120;
/** Shows a whole HMI page at 100 %; the box is capped by the editors area, the zoom then fits. */
const DEFAULT_WIDTH = HMI_CANVAS_WIDTH + HORIZONTAL_CHROME;
const DEFAULT_HEIGHT = HMI_CANVAS_HEIGHT + VERTICAL_CHROME;
const MIN_WIDTH = 280;
const MIN_HEIGHT = 200;
/** Top left, under the toolbar: the floating 3D scene opens at the top right. */
const DEFAULT_POSITION = { x: 16, y: 46 };

/** The HMI simulation in a frame over the editors, which the user moves and resizes. */
export default function HmiSimulationFloatingBox() {
	const t = useT("hmiEditor.simulationView");
	const visible = useProjectStore(
		(s) =>
			s.ui.hmiSimulationFloatingVisible && s.mode === ProjectMode.SIMULATION,
	);
	const displayManager = useProjectStore((s) => s.hmiSimulationDisplayManager);
	const frame = useFloatingFrame(
		visible,
		getHmiSimulationFloatingFrame,
		setHmiSimulationFloatingFrame,
	);

	if (!visible) return null;

	return (
		<FloatingBox
			title={t("title")}
			closeLabel={t("close")}
			{...frame}
			position={frame.position ?? DEFAULT_POSITION}
			onClose={() => displayManager.close()}
			resizable
			width={DEFAULT_WIDTH}
			height={DEFAULT_HEIGHT}
			minWidth={MIN_WIDTH}
			minHeight={MIN_HEIGHT}
			actions={
				<HmiSimulationModeButtons
					current={ViewDisplayMode.FLOATING_BOX}
					sx={{ p: 0.25 }}
				/>
			}
		>
			<HmiSimulationPageView inFrame fitToContainer />
		</FloatingBox>
	);
}
