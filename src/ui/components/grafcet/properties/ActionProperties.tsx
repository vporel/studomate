"use client";

import Action, {
	ACTION_TYPES_TO_EXECUTION_MODES,
	ActionExecutionMode,
	ActionType,
} from "@/schemas/grafcet/action.schema";
import { useT } from "@/ui/i18n/useT";
import { MenuItem, TextField } from "@mui/material";
import { useGrafcetStore } from "../context/GrafcetContext";
import type { ActionNodeType } from "../nodes/ActionNode";
import NodeSizeProperties from "./NodeSizeProperties";
import PropertyTextField from "@/ui/components/properties/PropertyTextField";
import useElementTextProperty from "./useElementTextProperty";

const toData = (expression: string) => ({ expression });

export default function ActionProperties({ node }: { node: ActionNodeType }) {
	const t = useT("grafcetEditor.properties");
	const tMenu = useT("grafcetEditor.menu");
	const tType = useT("grafcetEditor.actionTypes");
	const tMode = useT("grafcetEditor.actionModes");
	const workflowManager = useGrafcetStore((state) => state.workflowManager);
	const expression = useElementTextProperty(node.id, "action", toData);
	const modes = ACTION_TYPES_TO_EXECUTION_MODES[node.data.type];

	return (
		<>
			<TextField
				select
				fullWidth
				size="small"
				label={tMenu("actionType")}
				value={node.data.type}
				onChange={(e) =>
					workflowManager.updateNodeData(node.id, {
						type: e.target.value as ActionType,
					})
				}
			>
				{Object.values(ActionType).map((type) => (
					<MenuItem key={type} value={type}>
						{tType(type)}
					</MenuItem>
				))}
			</TextField>
			{modes.length > 0 && (
				<TextField
					select
					fullWidth
					size="small"
					label={tMenu("actionMode")}
					value={node.data.executionMode ?? ""}
					onChange={(e) =>
						workflowManager.updateNodeData(node.id, {
							executionMode: e.target.value as ActionExecutionMode,
						})
					}
				>
					{modes.map((mode) => (
						<MenuItem key={mode} value={mode}>
							{tMode(mode)}
						</MenuItem>
					))}
				</TextField>
			)}
			<PropertyTextField
				label={t("expression")}
				value={node.data.expression}
				multiline
				{...expression}
			/>
			<NodeSizeProperties
				node={node}
				min={Action.MIN_DIMENSIONS}
				max={Action.MAX_DIMENSIONS}
			/>
		</>
	);
}
