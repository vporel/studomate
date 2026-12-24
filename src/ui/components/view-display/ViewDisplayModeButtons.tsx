"use client";

import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import PictureInPictureAltIcon from "@mui/icons-material/PictureInPictureAlt";
import TabIcon from "@mui/icons-material/Tab";
import ViewSidebarIcon from "@mui/icons-material/ViewSidebar";
import { IconButton, type SxProps, type Theme } from "@mui/material";
import { type ComponentType } from "react";
import { ViewDisplayMode } from "@/ui/stores/project/view-display-mode.enum";

const MODE_ICONS: Record<
	ViewDisplayMode,
	ComponentType<{ fontSize?: "small" }>
> = {
	[ViewDisplayMode.SIDE_PANEL]: ViewSidebarIcon,
	[ViewDisplayMode.FLOATING_BOX]: PictureInPictureAltIcon,
	[ViewDisplayMode.PAGE]: TabIcon,
	[ViewDisplayMode.BROWSER_TAB]: OpenInNewIcon,
};

/** One button per mode in `modes`, which shows a view in that mode. */
export default function ViewDisplayModeButtons({
	modes,
	getLabel,
	onShow,
	sx,
}: {
	modes: readonly ViewDisplayMode[];
	getLabel: (mode: ViewDisplayMode) => string;
	onShow: (mode: ViewDisplayMode) => void;
	sx?: SxProps<Theme>;
}) {
	return modes.map((mode) => {
		const Icon = MODE_ICONS[mode];
		return (
			<IconButton
				key={mode}
				size="small"
				onClick={() => onShow(mode)}
				aria-label={getLabel(mode)}
				title={getLabel(mode)}
				sx={sx}
			>
				<Icon fontSize="small" />
			</IconButton>
		);
	});
}
