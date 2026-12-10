"use client";

import { GRAFCET_MAX_PAGE_SIZE } from "@/schemas/grafcet/grafcet.schema";
import { useT } from "@/ui/i18n/useT";
import { resizeGrafcetPageTo } from "@/ui/utils/grafcet/grafcet-page-resize";
import { Box } from "@mui/material";
import { useShallow } from "zustand/shallow";
import { useGrafcetStore, useGrafcetStoreApi } from "../context/GrafcetContext";
import PropertyNumberField from "@/ui/components/properties/PropertyNumberField";

/** Size of the page, with the same limits as when its sides are dragged, but not snapped to the grid. */
export default function GrafcetPageProperties() {
	const t = useT("grafcetEditor.properties");
	const store = useGrafcetStoreApi();
	const { width, height } = useGrafcetStore(
		useShallow((state) => state.grafcet.getPageSize()),
	);
	const workflowManager = useGrafcetStore((state) => state.workflowManager);

	const resize = (size: { width: number; height: number }) =>
		workflowManager.resizePage(
			resizeGrafcetPageTo(store.getState().grafcet, size),
		);

	return (
		<Box sx={{ display: "flex", gap: 1 }}>
			<PropertyNumberField
				label={t("width")}
				value={width}
				max={GRAFCET_MAX_PAGE_SIZE.width}
				onCommit={(value) => resize({ width: value, height })}
			/>
			<PropertyNumberField
				label={t("height")}
				value={height}
				max={GRAFCET_MAX_PAGE_SIZE.height}
				onCommit={(value) => resize({ width, height: value })}
			/>
		</Box>
	);
}
