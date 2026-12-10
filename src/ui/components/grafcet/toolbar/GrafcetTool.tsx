"use client";

import {
	type GrafcetElementsTranslator,
	grafcetElementTypeLabel,
} from "@/ui/components/grafcet/flow/describe-grafcet-element";
import useCanEditActivePage from "@/ui/components/projects/useCanEditActivePage";
import { useT } from "@/ui/i18n/useT";
import { Box, Tooltip } from "@mui/material";
import React from "react";
import { useGrafcetStore } from "../context/GrafcetContext";
import setGrafcetDragPreview from "./grafcet-drag-preview";
import {
	DraggedGrafcetElement,
	useGrafcetToolbarDnD,
} from "./GrafcetToolbarDnDContext";

const GrafcetTool = ({
	element,
	disabled,
	children,
}: {
	element: DraggedGrafcetElement;
	disabled?: boolean;
	children: React.ReactElement;
}) => {
	const { setDraggedItem } = useGrafcetToolbarDnD();
	const canEdit = useCanEditActivePage();
	const zoom = useGrafcetStore((state) => state.zoom) ?? 1;
	const t = useT(
		"grafcetEditor.elements",
	) as unknown as GrafcetElementsTranslator;
	const tMenu = useT("grafcetEditor.menu");
	disabled = disabled || !canEdit;
	const label =
		element.type === "step" && element.extraData?.initial
			? tMenu("initialStep")
			: grafcetElementTypeLabel(element.type, t);

	return (
		<Tooltip title={label} arrow>
			<Box
				aria-label={label}
				className={`grafcet-toolbar__tool grafcet-toolbar__${element.type} ${
					disabled ? " grafcet-toolbar__tool--disabled" : ""
				}`}
				sx={{
					width: "fit-content",
					cursor: disabled ? "not-allowed" : "grab",
					userSelect: "none",
					textAlign: "center",
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					opacity: disabled ? 0.4 : 1,
					"&:hover": {
						background: "rgb(240, 240, 240)",
					},
				}}
				draggable={!disabled}
				onDragStart={(e) => {
					setDraggedItem(element);
					e.dataTransfer.effectAllowed = "move";
					setGrafcetDragPreview(
						e.dataTransfer,
						element,
						zoom,
						grafcetElementTypeLabel("comment", t),
					);
				}}
			>
				{children}
			</Box>
		</Tooltip>
	);
};

export default GrafcetTool;
