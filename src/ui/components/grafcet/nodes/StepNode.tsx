"use client";
import Step, {
	STEP_HANDLE_SOURCE_ACTION,
	STEP_HANDLE_SOURCE_ACTION_LIMIT,
	STEP_HANDLE_SOURCE_SUCCESSOR,
	STEP_HANDLE_TARGET_PREDECESSOR,
	StepData,
} from "@/schemas/grafcet/step.schema";
import GrafcetHandle from "./GrafcetHandle";
import LockIcon from "@mui/icons-material/Lock";
import { Box, SxProps, Theme, useTheme } from "@mui/material";
import { Node, NodeProps, Position } from "@xyflow/react";
import React, { type FC, useMemo } from "react";

import { getStepActivityVariableId } from "@/project-analyser/analysers/grafcet/grafcet-variable-ids";
import StepHelper from "@/schemas/grafcet/helpers/step.helper";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { usePageVisible } from "@/ui/components/pages/page-visibility-context";
import { useGrafcetStore } from "../context/GrafcetContext";
import GrafcetNode from "./GrafcetNode";
import { STEP_NUMBER_CODEC } from "./step-number-text";
import StepNumberInput from "./StepNumberInput";
import useWithTextNodeValue from "./useWithTextNodeValue";

export type StepNodeType = Node<StepData> & { type: "step" };

export type StepNodeProps = NodeProps<StepNodeType>;

const STEP_NODE_SX: SxProps<Theme> = {
	width: Step.DEFAULT_DIMENSIONS.width + "px",
	height: Step.DEFAULT_DIMENSIONS.height + "px",
	borderRadius: "5px",
	transition: "background .2s ease, borderColor .2s ease",
	display: "flex",
	justifyContent: "center",
	position: "relative",
};

const StepNode: FC<StepNodeProps> = ({ id, data, selected }) => {
	const th = useTheme();
	const inputRef = React.useRef<HTMLInputElement>(null);
	const borderColor = selected ? th.palette.primary.main : "black";
	const [
		editingNumber,
		setEditingNumber,
		editing,
		setEditing,
		saveNumber,
		error,
	] = useWithTextNodeValue(id, "step", data, "number", STEP_NUMBER_CODEC);
	const grafcetId = useGrafcetStore((state) => state.grafcet.id);
	const macroNumber = useGrafcetStore((state) => state.grafcet.macroNumber);
	const pageVisible = usePageVisible();
	const stepVariableId = useMemo(
		() => getStepActivityVariableId(grafcetId, data),
		[grafcetId, data],
	);
	const activeInSimulation = useProjectStore(
		(state) =>
			pageVisible &&
			state.simulationVariablesStates[stepVariableId]?.value === true,
	);
	const forcedValue = useProjectStore((state) =>
		pageVisible ? state.forcedVariables[stepVariableId] : undefined,
	);
	const isForced = forcedValue !== undefined;

	const nodeSx = useMemo<SxProps<Theme>>(
		() => ({
			...STEP_NODE_SX,
			borderWidth: data.initial ? "4px" : "1px",
			borderStyle: data.initial ? "double" : "solid",
			borderColor: isForced ? "warning.main" : borderColor,
			backgroundColor: activeInSimulation ? th.palette.primary.main : "white",
			color: activeInSimulation ? "white" : "black",
			"&:hover": {
				backgroundColor: activeInSimulation ? "primary.main" : "#efefef",
			},
		}),
		[data.initial, isForced, borderColor, activeInSimulation, th],
	);

	const inputStyle = useMemo<React.CSSProperties>(
		() => ({
			height: "100%",
			borderRadius: "5px",
			backgroundColor: activeInSimulation ? th.palette.primary.main : "white",
			color: activeInSimulation ? "white" : "black",
		}),
		[activeInSimulation, th],
	);

	return (
		<>
			<GrafcetHandle
				limit={10}
				id={STEP_HANDLE_TARGET_PREDECESSOR}
				type="target"
				position={Position.Top}
				color={borderColor}
			/>
			<GrafcetHandle
				limit={1}
				id={STEP_HANDLE_SOURCE_SUCCESSOR}
				type="source"
				position={Position.Bottom}
				color={borderColor}
			/>
			<GrafcetHandle
				limit={STEP_HANDLE_SOURCE_ACTION_LIMIT}
				id={STEP_HANDLE_SOURCE_ACTION}
				type="source"
				position={Position.Right}
				color={borderColor}
			/>
			<GrafcetNode
				id={id}
				type="step"
				error={error}
				sx={nodeSx}
				onDoubleClick={() => {
					if (data.macroRole) return;
					setEditing(true);
					inputRef.current?.focus();
				}}
			>
				{isForced && (
					<LockIcon
						sx={{
							position: "absolute",
							top: 1,
							right: 2,
							fontSize: "10px",
							color: activeInSimulation ? "white" : "warning.main",
							pointerEvents: "none",
						}}
					/>
				)}
				{data.macroRole ? (
					<Box sx={{ alignSelf: "center", userSelect: "none" }}>
						{StepHelper.getLabel(data, macroNumber)}
					</Box>
				) : (
					<StepNumberInput
						inputRef={inputRef}
						className="step_node__input"
						value={editingNumber}
						editing={editing}
						onChange={setEditingNumber}
						onCommit={() => {
							setEditing(false);
							saveNumber();
						}}
						style={inputStyle}
					/>
				)}
			</GrafcetNode>
		</>
	);
};

export default StepNode;
