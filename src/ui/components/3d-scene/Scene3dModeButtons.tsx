"use client";

import { type SxProps, type Theme } from "@mui/material";
import { ViewDisplayMode } from "@/ui/stores/project/view-display-mode.enum";
import { useT } from "@/ui/i18n/useT";
import ViewDisplayModeButtons from "../view-display/ViewDisplayModeButtons";
import { useProjectStore } from "../projects/ProjectContext";

/** The modes of the environment the scene can switch to from `current`. */
export function useOtherScene3dModes(
	current: ViewDisplayMode,
): readonly ViewDisplayMode[] {
	const availableModes = useProjectStore(
		(state) => state.scene3dDisplayManager.availableModes,
	);
	return availableModes.filter((mode) => mode !== current);
}

/** One button per mode in `modes`, which shows the scene in that mode. */
export default function Scene3dModeButtons({
	modes,
	sx,
}: {
	modes: readonly ViewDisplayMode[];
	sx?: SxProps<Theme>;
}) {
	const t = useT("scene3d.showAs");
	const scene3dDisplayManager = useProjectStore(
		(state) => state.scene3dDisplayManager,
	);

	return (
		<ViewDisplayModeButtons
			modes={modes}
			getLabel={(mode) => t(mode)}
			onShow={(mode) => scene3dDisplayManager.show(mode)}
			sx={sx}
		/>
	);
}
