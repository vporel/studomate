"use client";

import { getMacroVariableId } from "@/project-analyser/analysers/grafcet/grafcet-variable-ids";
import MacroStep, { MacroStepData } from "@/schemas/grafcet/macro-step.schema";
import MacroStepHelper from "@/schemas/grafcet/helpers/macro-step.helper";
import {
	STEP_HANDLE_SOURCE_SUCCESSOR,
	STEP_HANDLE_TARGET_PREDECESSOR,
} from "@/schemas/grafcet/step.schema";
import { usePageVisible } from "@/ui/components/pages/page-visibility-context";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import useCanEditActivePage from "@/ui/components/projects/useCanEditActivePage";
import { Box, useTheme } from "@mui/material";
import { Node, NodeProps, Position } from "@xyflow/react";
import { useGrafcetStore } from "../context/GrafcetContext";
import React, { type FC, useState } from "react";
import GrafcetHandle from "./GrafcetHandle";
import GrafcetNode from "./GrafcetNode";
import { isStepNumberDraft, parseStepNumber } from "./step-number-text";
import StepNumberInput from "./StepNumberInput";
import useOpenMacroExpansion from "./useOpenMacroExpansion";

export type MacroStepNodeType = Node<MacroStepData> & { type: "macro-step" };

export type MacroStepNodeProps = NodeProps<MacroStepNodeType>;

/** Distance, in px, between the top or bottom of the square and its horizontal line. */
const LINE_OFFSET = 7;

/** The number takes the colour of the square, which changes in simulation and on hover. */
const INHERITED_COLOR = { color: "inherit" };

const MacroStepNode: FC<MacroStepNodeProps> = ({ id, data, selected }) => {
	const th = useTheme();
	const inputRef = React.useRef<HTMLInputElement>(null);
	const borderColor = selected ? th.palette.primary.main : "black";
	const macroNumber = useProjectStore((state) =>
		state.project
			? (MacroStepHelper.getExpansion(data, state.project.programs)
					?.macroNumber ?? "")
			: "",
	);
	const linked = useProjectStore(
		(state) =>
			!!state.project &&
			!!MacroStepHelper.getExpansion(data, state.project.programs),
	);
	const pageVisible = usePageVisible();
	const activeInSimulation = useProjectStore(
		(state) =>
			pageVisible &&
			state.simulationVariablesStates[getMacroVariableId(data.expansionId)]
				?.value === true,
	);
	const workflowManager = useGrafcetStore((state) => state.workflowManager);
	const openExpansion = useOpenMacroExpansion();
	const canEdit = useCanEditActivePage();
	/** The number being typed, null outside an edit. */
	const [draft, setDraft] = useState<string | null>(null);

	const commitNumber = () => {
		if (draft === null) return;
		setDraft(null);
		//A pasted text goes through the keyboard filter of the input
		if (!isStepNumberDraft(draft)) return;
		workflowManager.setMacroNumber(data.expansionId, parseStepNumber(draft));
	};

	const lineSx = {
		position: "absolute",
		left: 0,
		right: 0,
		height: "1px",
		backgroundColor: borderColor,
	} as const;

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
			<GrafcetNode
				id={id}
				type="macro-step"
				sx={{
					width: MacroStep.DEFAULT_DIMENSIONS.width + "px",
					height: MacroStep.DEFAULT_DIMENSIONS.height + "px",
					border: "1px solid",
					borderColor,
					borderRadius: "5px",
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					position: "relative",
					backgroundColor: activeInSimulation
						? th.palette.primary.main
						: "white",
					color: activeInSimulation ? "white" : "black",
					"&:hover": {
						backgroundColor: activeInSimulation ? "primary.main" : "#efefef",
					},
				}}
				onDoubleClick={() => openExpansion(data.expansionId)}
			>
				<Box sx={{ ...lineSx, top: LINE_OFFSET }} />
				{/* A double click on the label renames the macro, elsewhere it opens its expansion */}
				<Box
					className="macro_step_node__label"
					sx={{ display: "flex", alignItems: "center", userSelect: "none" }}
					onDoubleClick={(e) => {
						if (!linked || !canEdit) return;
						e.stopPropagation();
						setDraft(String(macroNumber));
						inputRef.current?.focus();
					}}
				>
					M
					<Box sx={{ width: `${String(draft ?? macroNumber).length || 1}ch` }}>
						<StepNumberInput
							inputRef={inputRef}
							className="macro_step_node__input"
							value={draft ?? String(macroNumber)}
							editing={draft !== null}
							onChange={(value) => {
								if (draft !== null) setDraft(value);
							}}
							onCommit={commitNumber}
							style={INHERITED_COLOR}
						/>
					</Box>
				</Box>
				<Box sx={{ ...lineSx, bottom: LINE_OFFSET }} />
			</GrafcetNode>
		</>
	);
};

export default MacroStepNode;
