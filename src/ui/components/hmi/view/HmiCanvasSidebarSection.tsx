"use client";

import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { Box, IconButton, Tooltip, Typography } from "@mui/material";
import { ReactNode } from "react";
import { useT } from "@/ui/i18n/useT";

interface HmiCanvasSidebarSectionProps {
	title: string;
	children: ReactNode;
	/** Takes the height left by the other sections, and never less than a few rows. The others
	 * take the height of their content, and shrink when the column lacks room. */
	fillRemainingSpace?: boolean;
	collapsed: boolean;
	onToggle: () => void;
}

/** Bloc repliable de la colonne latérale du canvas HMI (voir `HmiCanvas`) — un titre avec une
 * icône de repli à droite, et son contenu en dessous quand déplié. */
const HmiCanvasSidebarSection = ({
	title,
	children,
	fillRemainingSpace,
	collapsed,
	onToggle,
}: HmiCanvasSidebarSectionProps) => {
	const t = useT("hmiEditor.panel");
	return (
		<Box
			sx={{
				display: "flex",
				flexDirection: "column",
				minHeight: 0,
				flex: collapsed
					? "0 0 auto"
					: fillRemainingSpace
						? "1 0 160px"
						: "0 1 auto",
				borderBottom: "1px solid #e0e0e0",
			}}
		>
			<Box
				sx={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					flexShrink: 0,
					px: 1.5,
					py: 1,
				}}
			>
				<Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
					{title}
				</Typography>
				<Tooltip title={collapsed ? t("expand") : t("collapse")}>
					<IconButton
						size="small"
						onClick={onToggle}
						aria-label={
							collapsed
								? t("expandNamed", { name: String(title) })
								: t("collapseNamed", { name: String(title) })
						}
					>
						{collapsed ? (
							<ExpandMoreIcon fontSize="small" />
						) : (
							<ExpandLessIcon fontSize="small" />
						)}
					</IconButton>
				</Tooltip>
			</Box>
			{!collapsed && (
				<Box sx={{ minHeight: 0, overflow: "auto" }}>{children}</Box>
			)}
		</Box>
	);
};

export default HmiCanvasSidebarSection;
