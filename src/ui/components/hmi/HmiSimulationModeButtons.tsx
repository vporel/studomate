"use client";

import ViewDisplayModeButtons from "@/ui/components/view-display/ViewDisplayModeButtons";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { useT } from "@/ui/i18n/useT";
import { ViewDisplayMode } from "@/ui/stores/project/view-display-mode.enum";
import type { SxProps, Theme } from "@mui/material";

/** The buttons that move the HMI simulation from `current` to another mode. */
export default function HmiSimulationModeButtons({
	current,
	sx,
}: {
	current: ViewDisplayMode;
	sx?: SxProps<Theme>;
}) {
	const t = useT("hmiEditor.showAs");
	const displayManager = useProjectStore((s) => s.hmiSimulationDisplayManager);

	return (
		<ViewDisplayModeButtons
			modes={displayManager.availableModes.filter((mode) => mode !== current)}
			getLabel={(mode) => t(mode as "page" | "floating-box" | "browser-tab")}
			onShow={(mode) => displayManager.show(mode)}
			sx={sx}
		/>
	);
}
