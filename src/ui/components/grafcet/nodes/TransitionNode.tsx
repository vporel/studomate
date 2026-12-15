"use client";
import { EDGE_SYMBOLS, EdgeType } from "@/expression-language/edges";
import Transition, {
	TRANSITION_HANDLE_SOURCE_SUCCESSOR,
	TRANSITION_HANDLE_TARGET_PREDECESSOR,
	TransitionData,
} from "@/schemas/grafcet/transition.schema";
import GrafcetHandle from "./GrafcetHandle";
import { Box, useTheme } from "@mui/material";
import { Node, NodeProps, Position } from "@xyflow/react";
import React, { type FC } from "react";

import { usePageVisible } from "@/ui/components/pages/page-visibility-context";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import GrafcetNode from "./GrafcetNode";
import useWithTextNodeValue from "./useWithTextNodeValue";

export type TransitionNodeType = Node<TransitionData> & {
	type: "transition";
};

export type TransitionNodeProps = NodeProps<TransitionNodeType>;

const TEXTAREA_LINE_HEIGHT_REM = 1.2;
const TEXTAREA_MAX_LINES = 6;

// Shared by the textarea and its hidden mirror: the mirror sizes the clickable area at rest,
// so both must lay out the text identically.
const TEXT_TYPOGRAPHY = {
	margin: 0,
	padding: 0,
	fontFamily: "inherit",
	fontSize: "0.75rem",
	lineHeight: `${TEXTAREA_LINE_HEIGHT_REM}rem`,
} as const;

/** Formate un temps écoulé de tempo (en ms) en secondes, ex. `1500` → `"1.5s"`, `5000` → `"5.0s"`. */
function formatTimerElapsed(elapsedMs: number): string {
	const seconds = Math.round(elapsedMs / 100) / 10;
	return `${seconds.toFixed(1)}s`;
}

function getTimerElapsedDisplay(
	entries: { label: string; value: number }[],
): string | null {
	if (entries.length === 0) return null;
	if (entries.length === 1) return formatTimerElapsed(entries[0].value);
	return entries
		.map((entry) => `${entry.label}/${formatTimerElapsed(entry.value)}`)
		.join(", ");
}

/** Ajuste la hauteur de la textarea à son contenu (rétrécit d'abord pour permettre la réduction). */
function fitTextareaHeight(el: HTMLTextAreaElement | null): void {
	if (!el) return;
	el.style.height = "auto";
	// A page that is not displayed has no layout: `scrollHeight` is 0 and a fixed height of 0px
	// would hide the text until the next edit. The height is set again once the page is shown.
	if (el.scrollHeight > 0) el.style.height = el.scrollHeight + "px";
}

/** Alt+↑ / Alt+↓ type the edge symbols. AltGr, reported as Ctrl+Alt on Windows, is left alone. */
function getEdgeShortcut(e: React.KeyboardEvent): EdgeType | null {
	if (!e.altKey || e.ctrlKey || e.metaKey) return null;
	if (e.key === "ArrowUp") return "rising";
	if (e.key === "ArrowDown") return "falling";
	return null;
}

const TransitionNode: FC<TransitionNodeProps> = ({ id, data, selected }) => {
	const th = useTheme();
	const textareaRef = React.useRef<HTMLTextAreaElement>(null);
	const [
		editingExpression,
		setEditingExpression,
		editing,
		setEditing,
		saveExpression,
		error,
	] = useWithTextNodeValue(id, "transition", data, "expression");
	const pageVisible = usePageVisible();
	// La hauteur impérative posée par `onChange` n'est pas réappliquée aux rendus suivants
	// (blur, montage, mise à jour externe) : sans ce recalcul, la textarea retombe sur sa
	// hauteur plafonnée et une scrollbar apparaît dès la 2ᵉ ligne.
	React.useLayoutEffect(() => {
		fitTextareaHeight(textareaRef.current);
	}, [editingExpression, pageVisible]);
	const observedValues = useProjectStore((state) =>
		pageVisible ? state.observableExpressionsValues[id] : undefined,
	);
	const trueInSimulator =
		observedValues?.some((v) => v.label === null && v.value === true) ?? false;
	const timerElapsedEntries = (observedValues ?? []).filter(
		(v): v is { label: string; value: number } =>
			v.label !== null && typeof v.value === "number",
	);
	const timerElapsedDisplay = getTimerElapsedDisplay(timerElapsedEntries);
	const colorIfTrueInSimulation = th.palette.primary.main;
	const borderColor = trueInSimulator
		? colorIfTrueInSimulation
		: selected
			? th.palette.primary.main
			: "black";

	return (
		<>
			<GrafcetHandle
				limit={1}
				id={TRANSITION_HANDLE_TARGET_PREDECESSOR}
				type="target"
				position={Position.Top}
				color={borderColor}
			/>
			<GrafcetHandle
				limit={1}
				id={TRANSITION_HANDLE_SOURCE_SUCCESSOR}
				type="source"
				position={Position.Bottom}
				color={borderColor}
			/>
			<GrafcetNode
				id={id}
				type="transition"
				error={error}
				sx={{
					position: "relative",
					width: Transition.DEFAULT_DIMENSIONS.width + "px",
					height: Transition.DEFAULT_DIMENSIONS.height + "px",
					display: "flex",
					justifyContent: "center",
					alignItems: "center",
				}}
				onDoubleClick={() => {
					setEditing(true);
					textareaRef.current?.focus();
				}}
			>
				<Box
					sx={{
						width: "1px",
						marginLeft: "-0.5px",
						height: "100%",
						background: borderColor,
						position: "relative",
						"&::before": {
							content: '""',
							position: "absolute",
							width: "25px",
							height: "2px",
							background: borderColor,
							top: "50%",
							left: "-12.5px",
						},
					}}
				></Box>
				{timerElapsedDisplay && (
					<Box
						sx={{
							position: "absolute",
							top: "50%",
							right: "calc(100% - 2px)",
							transform: "translateY(calc(-50% + 2px))",
							fontSize: "0.65rem",
							color: th.palette.text.secondary,
							whiteSpace: "nowrap",
							pointerEvents: "none",
						}}
					>
						{timerElapsedDisplay}
					</Box>
				)}
				<Box
					sx={{
						position: "absolute",
						left: "calc(100% + 5px)",
						height: "100%",
						width: "230px",
						display: "flex",
						alignItems: "center",
						pointerEvents: "none",
					}}
				>
					<Box
						className="transition_node__text"
						sx={{
							display: "grid",
							width: editing ? "100%" : "fit-content",
							maxWidth: "100%",
							pointerEvents: editing || editingExpression ? "auto" : "none",
						}}
					>
						<Box
							component="span"
							aria-hidden
							sx={{
								...TEXT_TYPOGRAPHY,
								gridArea: "1 / 1",
								visibility: "hidden",
								whiteSpace: "pre-wrap",
								overflowWrap: "anywhere",
							}}
						>
							{editingExpression + " "}
						</Box>
						<textarea
							ref={textareaRef}
							className="node__input transition_node__textarea nodrag"
							value={editingExpression}
							onChange={(e) => {
								setEditingExpression(e.target.value);
								fitTextareaHeight(e.target);
							}}
							onKeyDown={(e) => {
								const edge = editing ? getEdgeShortcut(e) : null;
								if (edge) {
									e.preventDefault();
									const textarea = e.currentTarget;
									textarea.setRangeText(
										EDGE_SYMBOLS[edge],
										textarea.selectionStart,
										textarea.selectionEnd,
										"end",
									);
									setEditingExpression(textarea.value);
									fitTextareaHeight(textarea);
									return;
								}
								if ((e.key === "Enter" && !e.shiftKey) || e.key === "Escape") {
									//The save is done only on blur to avoid multiple saves when pressing enter
									textareaRef.current?.blur();
								}
							}}
							onBlur={() => {
								setEditing(false);
								saveExpression();
							}}
							rows={1}
							style={{
								...TEXT_TYPOGRAPHY,
								gridArea: "1 / 1",
								width: 0,
								minWidth: "100%",
								height: "auto",
								maxHeight: `${TEXTAREA_LINE_HEIGHT_REM * TEXTAREA_MAX_LINES}rem`,
								border: "none",
								outline: "none",
								resize: "none",
								overflowY: "auto",
								pointerEvents: !editing ? "none" : "all",
								color: trueInSimulator ? colorIfTrueInSimulation : "black",
								background: "transparent",
							}}
						/>
					</Box>
				</Box>
			</GrafcetNode>
		</>
	);
};

export default TransitionNode;
