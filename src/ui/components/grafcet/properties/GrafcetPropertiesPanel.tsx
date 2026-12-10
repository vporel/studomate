"use client";

import { useAppContext } from "@/ui/components/AppContext";
import EditorPropertiesPanel from "@/ui/components/properties/EditorPropertiesPanel";
import { useT } from "@/ui/i18n/useT";
import CloseIcon from "@mui/icons-material/Close";
import { Box, IconButton, Typography } from "@mui/material";
import { useShallow } from "zustand/shallow";
import { useGrafcetStore } from "../context/GrafcetContext";
import GrafcetElementProperties from "./GrafcetElementProperties";
import GrafcetPageProperties from "./GrafcetPageProperties";
import useGrafcetPropertiesAvailable from "./useGrafcetPropertiesAvailable";

function PanelContent() {
	const { setViewAppearance } = useAppContext();
	const t = useT("grafcetEditor.properties");
	const tType = useT("grafcetEditor.elements.types");
	const selected = useGrafcetStore(
		useShallow((state) => state.nodes.filter((node) => node.selected)),
	);
	const sole = selected.length === 1 ? selected[0] : null;

	return (
		<>
			<Box
				sx={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
				}}
			>
				<Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
					{t("title")}
				</Typography>
				<IconButton
					size="small"
					aria-label={t("close")}
					onClick={() =>
						setViewAppearance((view) => ({
							...view,
							grafcetProperties: false,
						}))
					}
				>
					<CloseIcon fontSize="small" />
				</IconButton>
			</Box>
			<Typography variant="body2" color="text.secondary">
				{sole
					? tType(sole.type!)
					: selected.length > 1
						? t("multipleSelected", { count: selected.length })
						: t("page")}
			</Typography>
			{sole ? (
				//Remounted from one element to another, so that a field saves on the right one
				<GrafcetElementProperties key={sole.id} node={sole} />
			) : (
				selected.length === 0 && <GrafcetPageProperties />
			)}
		</>
	);
}

/** Properties of the selected element, or of the page. Only shown while the grafcet can be edited. */
export default function GrafcetPropertiesPanel() {
	const { viewAppearance } = useAppContext();
	const grafcetId = useGrafcetStore((state) => state.grafcet.id);
	const available = useGrafcetPropertiesAvailable(grafcetId);

	if (!viewAppearance.grafcetProperties || !available) return null;

	return (
		<EditorPropertiesPanel
			className="grafcet-properties"
			data-tour="properties"
			sx={{ gap: 1.5, p: 1.5 }}
		>
			<PanelContent />
		</EditorPropertiesPanel>
	);
}
