"use client";

import { Dimensions } from "@/schemas/grafcet/shared-types";
import { clamp } from "@/lib/number";
import { useT } from "@/ui/i18n/useT";
import { getGrafcetPageExtent } from "@/ui/utils/grafcet/grafcet-utils";
import { Box } from "@mui/material";
import { useGrafcetStore, useGrafcetStoreApi } from "../context/GrafcetContext";
import { GrafcetNodeType } from "../flow/grafcet-nodes-definitions";
import PropertyNumberField from "@/ui/components/properties/PropertyNumberField";

/** Size of a resizable node, kept within the limits of its type and inside the page. */
export default function NodeSizeProperties({
	node,
	min,
	max,
}: {
	node: GrafcetNodeType;
	min: Dimensions;
	max?: Dimensions;
}) {
	const t = useT("grafcetEditor.properties");
	const store = useGrafcetStoreApi();
	const workflowManager = useGrafcetStore((state) => state.workflowManager);
	const size = {
		width: node.width ?? min.width,
		height: node.height ?? min.height,
	};

	const resize = (key: keyof Dimensions, value: number) => {
		const [, [right, bottom]] = getGrafcetPageExtent(
			store.getState().grafcet.getPageSize(),
		);
		const room =
			key === "width" ? right - node.position.x : bottom - node.position.y;
		const upper = Math.max(min[key], Math.min(max?.[key] ?? room, room));
		workflowManager.resizeNode(node.id, {
			...size,
			[key]: clamp(Math.round(value), min[key], upper),
		});
	};

	return (
		<Box sx={{ display: "flex", gap: 1 }}>
			<PropertyNumberField
				label={t("width")}
				value={size.width}
				onCommit={(value) => resize("width", value)}
			/>
			<PropertyNumberField
				label={t("height")}
				value={size.height}
				onCommit={(value) => resize("height", value)}
			/>
		</Box>
	);
}
