"use client";

import { createRandomId } from "@/ids";
import { ElementType } from "@/schemas/grafcet/element.schema";
import MacroStepHelper from "@/schemas/grafcet/helpers/macro-step.helper";
import useCanEditActivePage from "@/ui/components/projects/useCanEditActivePage";
import { FLOW_GRID_CELL_WIDTH } from "@/ui/constants";
import { useT } from "@/ui/i18n/useT";
import { useReactFlow } from "@xyflow/react";
import { useCallback } from "react";
import { toast } from "react-toastify";
import { MACRO_EXPANSION_DRAG_MIME_TYPE } from "@/ui/drag-mime-types";
import { useGrafcetStore } from "../context/GrafcetContext";
import { useGrafcetToolbarDnD } from "../toolbar/GrafcetToolbarDnDContext";
import newElementData from "../toolbar/new-element-data";
import {
	type GrafcetElementsTranslator,
	grafcetElementTypeLabel,
} from "./describe-grafcet-element";
import {
	GrafcetNodeType,
	GRAFCET_ELEMENTS_CONFIG,
} from "./grafcet-nodes-definitions";

const snapToGrid = (px: number) =>
	Math.round(px / FLOW_GRID_CELL_WIDTH) * FLOW_GRID_CELL_WIDTH || 0;

export default function useToolDragOverHandlers(): [
	handleToolDragOver: (e: React.DragEvent) => void,
	handleToolDrop: (e: React.DragEvent) => void,
] {
	const { draggedItem } = useGrafcetToolbarDnD();
	const { screenToFlowPosition } = useReactFlow();
	const workflowManager = useGrafcetStore((state) => state.workflowManager);
	const { getPrograms } = useGrafcetStore((state) => state.macroExpansions);
	const canEdit = useCanEditActivePage();
	const tToasts = useT("toasts");
	const t = useT(
		"grafcetEditor.elements",
	) as unknown as GrafcetElementsTranslator;

	const handleToolDragOver = useCallback((e: React.DragEvent) => {
		e.preventDefault();
		e.dataTransfer.dropEffect = "move";
	}, []);

	/** Where an element of that type goes when dropped: centered on the pointer, on the grid. */
	const getDropPosition = useCallback(
		(type: ElementType, e: React.DragEvent) => {
			const { width, height } =
				GRAFCET_ELEMENTS_CONFIG[type].elementClass.DEFAULT_DIMENSIONS;
			const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
			return {
				x: snapToGrid(position.x - width / 2),
				y: snapToGrid(position.y - height / 2),
			};
		},
		[screenToFlowPosition],
	);

	const dropElement = useCallback(
		(type: ElementType, data: unknown, e: React.DragEvent) => {
			const { width, height } =
				GRAFCET_ELEMENTS_CONFIG[type].elementClass.DEFAULT_DIMENSIONS;
			workflowManager.addDroppedNode({
				id: createRandomId(),
				type,
				position: getDropPosition(type, e),
				data,
				width,
				height,
			} as GrafcetNodeType);
		},
		[workflowManager, getDropPosition],
	);

	/** Places the macro-step of an expansion dragged from the explorer, or says why it cannot. */
	const dropMacroExpansion = useCallback(
		(expansionId: string, e: React.DragEvent) => {
			const programs = getPrograms();
			const expansion = MacroStepHelper.getExpansion({ expansionId }, programs);
			if (!expansion) return;
			if (!canEdit) {
				toast.error(tToasts("macroDropRefused.readOnly"));
				return;
			}
			const refusal = MacroStepHelper.getLinkRefusal(
				expansion,
				workflowManager.getGrafcet(),
				programs,
			);
			const macro = `M${expansion.macroNumber}`;
			if (refusal?.reason === "already-linked") {
				toast.error(
					tToasts("macroDropRefused.alreadyLinked", {
						macro,
						grafcetName: refusal.owner.name,
					}),
				);
				return;
			}
			if (refusal?.reason === "cycle") {
				toast.error(tToasts("macroDropRefused.cycle", { macro }));
				return;
			}
			dropElement("macro-step", { expansionId }, e);
		},
		[canEdit, getPrograms, workflowManager, dropElement, tToasts],
	);

	const handleToolDrop = useCallback(
		(e: React.DragEvent) => {
			e.preventDefault();
			//Read first: the last tool dragged from the toolbar stays set
			const expansionId = e.dataTransfer.getData(
				MACRO_EXPANSION_DRAG_MIME_TYPE,
			);
			if (expansionId) {
				dropMacroExpansion(expansionId, e);
				return;
			}
			if (!draggedItem) return;
			const { type } = draggedItem;
			dropElement(
				type,
				newElementData(
					draggedItem,
					GRAFCET_ELEMENTS_CONFIG[type].elementClass,
					grafcetElementTypeLabel("comment", t),
				),
				e,
			);
		},
		[draggedItem, dropElement, dropMacroExpansion, t],
	);

	return [handleToolDragOver, handleToolDrop];
}
