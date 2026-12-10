"use client";

import { EdgeType } from "@/expression-language/edges";
import { useT } from "@/ui/i18n/useT";
import { getReceptivityEdgeInfo } from "@/ui/utils/grafcet/receptivity-edge";
import { MenuItem, TextField } from "@mui/material";
import {
	applyReceptivityEdge,
	EDGE_CHOICES,
} from "../context-menu/transition-context-menu-items";
import { useGrafcetStore } from "../context/GrafcetContext";
import type { TransitionNodeType } from "../nodes/TransitionNode";
import PropertyTextField from "@/ui/components/properties/PropertyTextField";
import useElementTextProperty from "./useElementTextProperty";

const toData = (expression: string) => ({ expression });

export default function TransitionProperties({
	node,
}: {
	node: TransitionNodeType;
}) {
	const t = useT("grafcetEditor.properties");
	const tMenu = useT("grafcetEditor.menu");
	const workflowManager = useGrafcetStore((state) => state.workflowManager);
	const dialect = useGrafcetStore((state) => state.getDialect());
	const expression = useElementTextProperty(node.id, "transition", toData);
	const edgeInfo = getReceptivityEdgeInfo(node.data.expression, dialect);
	const outerEdge = typeof edgeInfo === "string" ? null : edgeInfo.outerEdge;

	return (
		<>
			<PropertyTextField
				label={t("receptivity")}
				value={node.data.expression}
				multiline
				{...expression}
			/>
			<TextField
				select
				fullWidth
				size="small"
				label={t("edge")}
				disabled={edgeInfo === "assignment"}
				value={outerEdge ?? "none"}
				onChange={(e) =>
					applyReceptivityEdge(
						workflowManager,
						node.id,
						e.target.value === "none" ? null : (e.target.value as EdgeType),
						dialect,
					)
				}
			>
				{EDGE_CHOICES.map(({ edge, labelKey }) => (
					<MenuItem key={labelKey} value={edge ?? "none"}>
						{tMenu(labelKey as never)}
					</MenuItem>
				))}
			</TextField>
		</>
	);
}
