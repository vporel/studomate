"use client";

import { getStepActivityVariableId } from "@/project-analyser/analysers/grafcet/grafcet-variable-ids";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import useCanEditActivePage from "@/ui/components/projects/useCanEditActivePage";
import useProjectClipboard from "@/ui/components/projects/useProjectClipboard";
import { useT } from "@/ui/i18n/useT";
import type { MenuTranslate } from "@/ui/lib/context-menu/context-menu";
import { ContextMenuItemType } from "@/ui/lib/context-menu/context-menu";
import ContextMenu from "@/ui/lib/context-menu/ContextMenu";
import useContextMenuBus from "@/ui/lib/context-menu/useContextMenuBus";
import useBooleanState from "@/ui/lib/hooks/useBooleanState";
import useExportProgramPdf from "@/ui/pdf/useExportProgramPdf";
import type { PdfExportProgramConfig } from "@/ui/pdf/usePdfExport";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import { getDefaultPageReset } from "@/ui/utils/grafcet/grafcet-page-resize";
import { GRAFCET_DEFAULT_PAGE_SIZE } from "@/schemas/grafcet/grafcet.schema";
import { toast } from "react-toastify";
import { XYPosition } from "@xyflow/react";
import { useCallback, useMemo, useState } from "react";
import { useGrafcetContext, useGrafcetStore } from "../context/GrafcetContext";
import {
	GrafcetNodeType,
	JunctionNodeType,
} from "../flow/grafcet-nodes-definitions";
import { ActionNodeType } from "../nodes/ActionNode";
import { StepNodeType } from "../nodes/StepNode";
import { TransitionNodeType } from "../nodes/TransitionNode";
import actionContextMenuItems from "./action-context-menu-items";
import defaultContextMenuItems from "./default-context-menu-items";
import {
	GrafcetContextMenuElement,
	GrafcetContextMenuProps,
} from "./grafcet-context-menu";
import junctionContextMenuItems from "./junction-context-menu-items";
import macroStepContextMenuItems from "./macro-step-context-menu-items";
import { MacroStepNodeType } from "../nodes/MacroStepNode";
import useOpenMacroExpansion from "../nodes/useOpenMacroExpansion";
import paneContextMenuItems from "./pane-context-menu-items";
import stepContextMenuItems from "./step-context-menu-items";
import transitionContextMenuItems from "./transition-context-menu-items";

/**
 *
 * @param param0 position : the position in the flow
 * @returns
 */
const GrafcetContextMenu = ({
	flowDimensions,
	pageResizable,
}: {
	flowDimensions: { width: number; height: number };
	/** False in an embedded editor, where the page keeps the size of the exercise. */
	pageResizable: boolean;
}) => {
	const { contextMenuEvents } = useGrafcetContext();
	const [element, setElement] = useState<GrafcetContextMenuElement>({
		type: "pane",
	});
	const [visible, show, hide] = useBooleanState(false);
	const [position, setPosition] = useState<XYPosition>({ x: 0, y: 0 });
	const [screenPosition, setScreenPosition] = useState<XYPosition>({
		x: 0,
		y: 0,
	});
	const viewManager = useGrafcetStore((state) => state.viewManager);
	const workflowManager = useGrafcetStore((state) => state.workflowManager);
	const copyCutPasteManager = useGrafcetStore(
		(state) => state.copyCutPasteManager,
	);
	const canPaste = useProjectClipboard((s) => s.entry?.scope === "grafcet");
	const grafcet = useGrafcetStore((state) => state.grafcet);
	const grafcetId = grafcet.id;
	const { getPrograms } = useGrafcetStore((state) => state.macroExpansions);
	const openExpansion = useOpenMacroExpansion();
	const getDialect = useGrafcetStore((state) => state.getDialect);
	const getExportConfig = useCallback(
		(): PdfExportProgramConfig => ({ type: "grafcet", program: grafcet }),
		[grafcet],
	);
	const inSimulation = useProjectStore(
		(state) => state.mode === ProjectMode.SIMULATION,
	);
	const canEdit = useCanEditActivePage();
	const canExport = useProjectStore((state) => state.capabilities.export);
	const simulationManager = useProjectStore((state) => state.simulationManager);
	const forcedVariables = useProjectStore((state) => state.forcedVariables);
	const crossReference = useProjectStore(
		(state) => state.capabilities.crossReference,
	);
	const setCrossReferenceFilter = useProjectStore(
		(state) => state.setCrossReferenceFilter,
	);
	const setCrossReferenceResultVisible = useProjectStore(
		(state) => state.setCrossReferenceResultVisible,
	);
	const openCrossReferences = useMemo(
		() =>
			crossReference
				? (variable: string, exact: boolean) => {
						setCrossReferenceFilter(variable, exact);
						setCrossReferenceResultVisible(true);
					}
				: null,
		[crossReference, setCrossReferenceFilter, setCrossReferenceResultVisible],
	);
	const onExport = useExportProgramPdf(getExportConfig);

	const tMenuRaw = useT("grafcetEditor.menu");
	const tActionTypesRaw = useT("grafcetEditor.actionTypes");
	const tActionModesRaw = useT("grafcetEditor.actionModes");
	const tToasts = useT("toasts");
	const tMenu = useMemo<MenuTranslate>(
		() => (key, values) => tMenuRaw(key as never, values as never),
		[tMenuRaw],
	);
	const tActionTypes = useMemo<MenuTranslate>(
		() => (key) => tActionTypesRaw(key as never),
		[tActionTypesRaw],
	);
	const tActionModes = useMemo<MenuTranslate>(
		() => (key) => tActionModesRaw(key as never),
		[tActionModesRaw],
	);

	//Groups of items, the groups will be separated with dividers
	const menuItems: ContextMenuItemType[][] = useMemo(() => {
		const items: ContextMenuItemType[][] = [];
		if (element.type == "pane") {
			const { width, height } = grafcet.getPageSize();
			const enlarged =
				width !== GRAFCET_DEFAULT_PAGE_SIZE.width ||
				height !== GRAFCET_DEFAULT_PAGE_SIZE.height;
			const onResetPageSize =
				canEdit && enlarged
					? () => {
							const reset = getDefaultPageReset(grafcet);
							if (reset) workflowManager.resizePage(reset);
							else toast.error(tToasts("pageResetContentTooLarge"));
						}
					: null;
			items.push(
				...paneContextMenuItems(
					viewManager,
					copyCutPasteManager,
					screenPosition,
					canPaste,
					tMenu,
					canExport ? onExport : null,
					pageResizable ? onResetPageSize : undefined,
				),
			);
		} else {
			if (element.type === "step") {
				const stepVariableId = getStepActivityVariableId(
					grafcetId,
					(element as StepNodeType).data,
				);
				items.push(
					...stepContextMenuItems(element as StepNodeType, tMenu, {
						inSimulation,
						canEdit,
						grafcet,
						workflowManager,
						stepVariableId,
						simulationManager,
						forcedVariables,
						programs: getPrograms(),
						openCrossReferences,
					}),
				);
			}
			if (element.type === "macro-step") {
				items.push(
					...macroStepContextMenuItems(element as MacroStepNodeType, tMenu, {
						canEdit,
						grafcet,
						programs: getPrograms(),
						workflowManager,
						openExpansion,
						openCrossReferences,
					}),
				);
			}
			if (element.type === "transition" && !inSimulation) {
				items.push(
					...transitionContextMenuItems(
						element as TransitionNodeType,
						grafcet,
						workflowManager,
						tMenu,
						{ dialect: getDialect(), canEdit },
					),
				);
			}
			const commonNodeItems = defaultContextMenuItems(
				element as GrafcetNodeType,
				workflowManager,
				copyCutPasteManager,
				tMenu,
			);
			if (element.type === "action") {
				items.push(
					...actionContextMenuItems(
						element as ActionNodeType,
						grafcet,
						inSimulation,
						workflowManager,
						tMenu,
						tActionTypes,
						tActionModes,
					),
				);
			}
			if (element.type.includes("junction")) {
				items.push(
					...junctionContextMenuItems(
						element as JunctionNodeType,
						contextMenuEvents,
						workflowManager,
						tMenu,
					),
				);
			}
			if (!inSimulation && canEdit) {
				items.push(...commonNodeItems);
			}
		}
		return items;
	}, [
		element,
		viewManager,
		workflowManager,
		copyCutPasteManager,
		canPaste,
		screenPosition,
		contextMenuEvents,
		onExport,
		canExport,
		inSimulation,
		grafcet,
		grafcetId,
		getDialect,
		canEdit,
		pageResizable,
		simulationManager,
		forcedVariables,
		getPrograms,
		openExpansion,
		openCrossReferences,
		tMenu,
		tToasts,
		tActionTypes,
		tActionModes,
	]);

	//Nothing to offer on an element once it can neither be edited nor forced, nor on the pane
	//when there is neither something to paste into nor a file to export.
	const showMenu = useCallback(
		(props: GrafcetContextMenuProps) => {
			const offersSomething =
				props.element.type === "pane"
					? canEdit || canExport
					: canEdit ||
						inSimulation ||
						(!!openCrossReferences &&
							(props.element.type === "step" ||
								props.element.type === "macro-step"));
			if (!offersSomething) return;
			setElement(props.element);
			setPosition(props.position);
			setScreenPosition(props.screenPosition);
			show();
		},
		[show, canEdit, canExport, inSimulation, openCrossReferences],
	);
	useContextMenuBus(contextMenuEvents, showMenu, hide);

	return (
		<ContextMenu
			visible={visible}
			position={position}
			menuItems={menuItems}
			onClose={hide}
			parentWidth={flowDimensions.width}
			parentHeight={flowDimensions.height}
		/>
	);
};

export default GrafcetContextMenu;
