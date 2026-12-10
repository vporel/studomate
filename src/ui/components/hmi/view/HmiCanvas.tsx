"use client";

import {
	HMI_CANVAS_HEIGHT,
	HMI_CANVAS_WIDTH,
} from "@/schemas/hmi/hmi-page.schema";
import { HmiAction } from "@/schemas/hmi/hmi-widget.schema";
import HmiContextMenu from "@/ui/components/hmi/context-menu/HmiContextMenu";
import { HmiContextMenuElement } from "@/ui/components/hmi/context-menu/hmi-context-menu";
import useContextMenuState from "@/ui/lib/context-menu/useContextMenuState";
import { useT } from "@/ui/i18n/useT";
import { useHmiStore } from "@/ui/components/hmi/HmiContext";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import usePageEditingEnabled from "@/ui/components/projects/usePageEditingEnabled";
import { Box, Typography } from "@mui/material";
import {
	MouseEvent as ReactMouseEvent,
	Ref,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { SNAP_GRID } from "@/ui/components/hmi/logic/constants";
import EditorPropertiesPanel from "@/ui/components/properties/EditorPropertiesPanel";
import HmiCanvasSidebarSection from "./HmiCanvasSidebarSection";
import HmiObjectsPanel from "./HmiObjectsPanel";
import HmiPagePropertiesPanel from "./HmiPagePropertiesPanel";
import HmiWidgetAnimationsPane from "./HmiWidgetAnimationsPane";
import HmiWidgetEventsPane from "./HmiWidgetEventsPane";
import HmiWidgetItem from "./HmiWidgetItem";
import HmiWidgetPropertiesPanel from "./HmiWidgetPropertiesPanel";
import useHmiCanvasDrop from "./useHmiCanvasDrop";
import useHmiMarqueeSelect, { HmiMarqueeRect } from "./useHmiMarqueeSelect";
import useHmiWidgetDrag, { HmiDragPreview } from "./useHmiWidgetDrag";
import useHmiWidgetResize, {
	HmiResizeDirection,
	HmiWidgetRect,
} from "./useHmiWidgetResize";

interface HmiCanvasProps {
	isSimulation: boolean;
	zoom: number;
	/** Set on the area that scrolls around the canvas, the sidebar excluded. */
	scrollAreaRef?: Ref<HTMLDivElement>;
}

const HmiCanvas = ({ isSimulation, zoom, scrollAreaRef }: HmiCanvasProps) => {
	const t = useT("hmiEditor.panel");
	const hmiPage = useHmiStore((s) => s.hmiPage);
	const selectedWidgetIds = useHmiStore((s) => s.selectedWidgetIds);
	const selectWidget = useHmiStore((s) => s.selectWidget);
	const setSelection = useHmiStore((s) => s.setSelection);
	const clearSelection = useHmiStore((s) => s.clearSelection);
	const setScreenToCanvasPosition = useHmiStore(
		(s) => s.setScreenToCanvasPosition,
	);
	const simulationManager = useProjectStore((s) => s.simulationManager);
	const hmiManager = useProjectStore((s) => s.hmiManager);
	const project = useProjectStore((s) => s.project);
	const editable = usePageEditingEnabled(hmiPage.id) && !isSimulation;
	//The design view of a page that cannot be edited still lets its widgets be selected and their
	//properties read.
	const inspectable = !isSimulation;
	const readOnly = inspectable && !editable;

	const [dragPreview, setDragPreview] = useState<HmiDragPreview | null>(null);
	const [geometryPreview, setGeometryPreview] = useState<HmiWidgetRect | null>(
		null,
	);
	const [marqueeRect, setMarqueeRect] = useState<HmiMarqueeRect | null>(null);

	const startDrag = useHmiWidgetDrag(zoom, setDragPreview);
	const startResize = useHmiWidgetResize(zoom, setGeometryPreview);
	const [onDragOver, onDrop] = useHmiCanvasDrop(zoom, !editable);

	const canvasWrapperRef = useRef<HTMLDivElement>(null);
	// Le `click` natif qui suit un glisser atterrit parfois sur le canvas (mousedown et mouseup
	// tous deux sur le fond vide) — sans ce garde-fou, `handleCanvasClick` effacerait aussitôt la
	// sélection que la sélection rectangulaire vient de poser.
	const suppressNextCanvasClickRef = useRef(false);
	const startMarqueeSelect = useHmiMarqueeSelect(
		canvasWrapperRef,
		zoom,
		Object.values(hmiPage.widgets),
		(ids) => {
			//The click that follows the release is dispatched in the same task: it consumes the
			//flag. A release outside the canvas produces none, and the flag must not outlive it.
			suppressNextCanvasClickRef.current = true;
			setTimeout(() => {
				suppressNextCanvasClickRef.current = false;
			}, 0);
			setSelection(ids);
		},
		setMarqueeRect,
	);
	const {
		visible: contextMenuVisible,
		element: contextMenuElement,
		position: contextMenuPosition,
		openContextMenu,
		closeContextMenu,
	} = useContextMenuState<HmiContextMenuElement>(canvasWrapperRef, {
		type: "pane",
	});

	// Convertisseur écran -> canvas pour le collage au curseur (voir HmiCopyCutPasteManager),
	// équivalent HMI de `rfInstance.screenToFlowPosition`. Recalculé à chaque changement de zoom.
	useEffect(() => {
		setScreenToCanvasPosition((clientX, clientY) => {
			const el = canvasWrapperRef.current;
			if (!el) return null;
			const rect = el.getBoundingClientRect();
			if (
				clientX < rect.left ||
				clientX > rect.right ||
				clientY < rect.top ||
				clientY > rect.bottom
			)
				return null;
			return {
				x: (clientX - rect.left) / zoom,
				y: (clientY - rect.top) / zoom,
			};
		});
	}, [zoom, setScreenToCanvasPosition]);

	/** Écrit une valeur dans la variable liée au widget — entrée physique ou mémoire. Une sortie
	 * n'est jamais ciblée : `HmiWidgetPropertiesPanel` l'exclut du sélecteur de variable pour tout
	 * widget écrivain. */
	const setVariableValue = useCallback(
		(mnemonic: string, value: boolean | number) => {
			if (!project) return;
			const variable = project.findVariableByMnemonic(mnemonic);
			if (!variable || variable.isReadOnly()) return;
			if (variable.getDirection() === "IN") {
				simulationManager.setPhysicalInputValue(variable.id, value);
			} else {
				simulationManager.setMemoryValue(variable.id, value);
			}
		},
		[project, simulationManager],
	);

	/** Exécute les actions liées à l'événement nommé du widget (voir `HmiWidgetEvents`) — `events`
	 * peut être absent de `widget.data` tant qu'aucune action n'y a été ajoutée. */
	const triggerWidgetEvent = useCallback(
		(widgetId: string, eventName: string) => {
			const widget = hmiPage.widgets[widgetId];
			if (!widget) return;
			const actions = (widget.data as { events?: Record<string, HmiAction[]> })
				.events?.[eventName];
			actions?.forEach((action) => hmiManager.executeAction(action));
		},
		[hmiPage.widgets, hmiManager],
	);

	const handleCanvasClick = () => {
		if (!inspectable) return;
		if (suppressNextCanvasClickRef.current) {
			suppressNextCanvasClickRef.current = false;
			return;
		}
		clearSelection();
	};

	/** Démarre la sélection rectangulaire — ne se déclenche que sur la zone vide du canvas : le
	 * mousedown d'un widget stoppe déjà sa propagation (voir `handleWidgetDragStart`). */
	const handleCanvasMouseDown = (e: ReactMouseEvent) => {
		if (!inspectable) return;
		startMarqueeSelect(e, selectedWidgetIds);
	};

	const handleCanvasContextMenu = (e: ReactMouseEvent) => {
		if (!editable) return;
		e.preventDefault();
		openContextMenu(e, { type: "pane" });
	};

	const handleWidgetContextMenu = useCallback(
		(e: ReactMouseEvent, widgetId: string) => {
			if (!editable) return;
			e.preventDefault();
			e.stopPropagation();
			if (!selectedWidgetIds.includes(widgetId)) selectWidget(widgetId);
			openContextMenu(e, { type: "widget", widgetId });
		},
		[editable, selectedWidgetIds, selectWidget, openContextMenu],
	);

	/** Clic simple = ne sélectionne que ce widget (sauf s'il fait déjà partie de la sélection en
	 * cours, auquel cas on la préserve pour pouvoir la glisser en groupe). Shift/Ctrl/Cmd =
	 * ajoute/retire ce widget de la sélection. Le glisser démarre sur le résultat, qu'il s'agisse
	 * d'un seul widget ou du groupe entier. */
	const handleWidgetDragStart = useCallback(
		(e: ReactMouseEvent, widgetId: string) => {
			if (!inspectable) return;
			e.stopPropagation();
			const additive = e.shiftKey || e.ctrlKey || e.metaKey;
			const nextSelection = additive
				? selectedWidgetIds.includes(widgetId)
					? selectedWidgetIds.filter((id) => id !== widgetId)
					: [...selectedWidgetIds, widgetId]
				: selectedWidgetIds.includes(widgetId)
					? selectedWidgetIds
					: [widgetId];
			setSelection(nextSelection);
			if (!editable || nextSelection.length === 0) return;
			const group = Object.values(hmiPage.widgets).filter((w) =>
				nextSelection.includes(w.id),
			);
			startDrag(e, group);
		},
		[
			inspectable,
			editable,
			selectedWidgetIds,
			setSelection,
			hmiPage.widgets,
			startDrag,
		],
	);

	const handleWidgetResizeStart = useCallback(
		(e: ReactMouseEvent, direction: HmiResizeDirection, widgetId: string) => {
			if (!editable) return;
			e.stopPropagation();
			const widget = hmiPage.widgets[widgetId];
			if (!widget) return;
			startResize(e, widget, direction);
		},
		[editable, hmiPage.widgets, startResize],
	);

	const selectedWidgets = Object.values(hmiPage.widgets).filter((w) =>
		selectedWidgetIds.includes(w.id),
	);
	const soleSelectedWidget =
		selectedWidgets.length === 1 ? selectedWidgets[0] : null;

	const [collapsedSections, setCollapsedSections] = useState({
		properties: false,
		objects: false,
	});
	const toggleSection = (section: keyof typeof collapsedSections) =>
		setCollapsedSections((collapsed) => ({
			...collapsed,
			[section]: !collapsed[section],
		}));

	return (
		<Box sx={{ display: "flex", flex: 1, minHeight: 0 }}>
			<Box
				ref={scrollAreaRef}
				sx={{
					flex: 1,
					minWidth: 0,
					overflow: "auto",
					backgroundColor: "rgb(235,235,235)",
					p: 2,
				}}
			>
				<Box
					sx={{
						display: "flex",
						justifyContent: "safe center",
						alignItems: "flex-start",
						p: 1,
					}}
				>
					{/* Conteneur aux dimensions zoomées — clippe le canvas transformé */}
					<Box
						data-tour="canvas"
						ref={canvasWrapperRef}
						onDragOver={onDragOver}
						onDrop={onDrop}
						sx={{
							position: "relative",
							overflow: "hidden",
							width: HMI_CANVAS_WIDTH * zoom,
							height: HMI_CANVAS_HEIGHT * zoom,
							flexShrink: 0,
						}}
					>
						{/* Canvas réel mis à l'échelle depuis le coin supérieur gauche */}
						<Box
							onClick={handleCanvasClick}
							onContextMenu={handleCanvasContextMenu}
							onMouseDown={handleCanvasMouseDown}
							sx={{
								width: HMI_CANVAS_WIDTH,
								height: HMI_CANVAS_HEIGHT,
								backgroundColor: "#fff",
								backgroundImage: !editable
									? "none"
									: "linear-gradient(to right, #e8e8e8 1px, transparent 1px), linear-gradient(to bottom, #e8e8e8 1px, transparent 1px)",
								backgroundSize: `${SNAP_GRID}px ${SNAP_GRID}px`,
								border: "1px solid #ccc",
								boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
								position: "relative",
								transformOrigin: "top left",
								transform: `scale(${zoom})`,
							}}
						>
							{Object.values(hmiPage.widgets).map((widget) => {
								const isSelected = selectedWidgetIds.includes(widget.id);
								return (
									<HmiWidgetItem
										key={widget.id}
										widget={widget}
										isSelected={isSelected}
										isSimulation={isSimulation}
										editable={editable}
										showResizeHandle={
											editable &&
											isSelected &&
											soleSelectedWidget?.id === widget.id
										}
										previewOffset={
											isSelected && dragPreview?.widgetIds.includes(widget.id)
												? { dx: dragPreview.dx, dy: dragPreview.dy }
												: undefined
										}
										previewSize={
											soleSelectedWidget?.id === widget.id
												? (geometryPreview?.size ?? undefined)
												: undefined
										}
										previewPosition={
											soleSelectedWidget?.id === widget.id
												? (geometryPreview?.position ?? undefined)
												: undefined
										}
										onSetVariableValue={setVariableValue}
										onTriggerEvent={triggerWidgetEvent}
										onDragStart={handleWidgetDragStart}
										onResizeStart={handleWidgetResizeStart}
										onContextMenu={handleWidgetContextMenu}
									/>
								);
							})}

							{marqueeRect && (
								<Box
									sx={{
										position: "absolute",
										left: marqueeRect.x,
										top: marqueeRect.y,
										width: marqueeRect.width,
										height: marqueeRect.height,
										border: "1px solid #1976d2",
										backgroundColor: "rgba(25, 118, 210, 0.1)",
										pointerEvents: "none",
									}}
								/>
							)}
						</Box>

						<HmiContextMenu
							visible={contextMenuVisible}
							element={contextMenuElement}
							position={contextMenuPosition}
							onClose={closeContextMenu}
							canvasWidth={HMI_CANVAS_WIDTH * zoom}
							canvasHeight={HMI_CANVAS_HEIGHT * zoom}
						/>
					</Box>
				</Box>
			</Box>

			{inspectable && (
				<EditorPropertiesPanel data-tour="properties">
					<HmiCanvasSidebarSection
						title={t("properties")}
						collapsed={collapsedSections.properties}
						onToggle={() => toggleSection("properties")}
					>
						{soleSelectedWidget ? (
							<HmiWidgetPropertiesPanel
								key={soleSelectedWidget.id}
								widget={soleSelectedWidget}
								onGeometryPreview={setGeometryPreview}
								readOnly={readOnly}
							/>
						) : selectedWidgets.length > 1 ? (
							<Typography
								sx={{ px: 1.5, pb: 1.5, fontSize: "0.8rem", color: "#888" }}
							>
								{t("multipleSelected", { count: selectedWidgets.length })}
							</Typography>
						) : (
							<HmiPagePropertiesPanel
								hmiPageId={hmiPage.id}
								readOnly={readOnly}
							/>
						)}
					</HmiCanvasSidebarSection>
					<HmiCanvasSidebarSection
						title={t("objects")}
						fillRemainingSpace
						collapsed={collapsedSections.objects}
						onToggle={() => toggleSection("objects")}
					>
						<HmiObjectsPanel />
					</HmiCanvasSidebarSection>
				</EditorPropertiesPanel>
			)}

			{soleSelectedWidget && (
				<HmiWidgetEventsPane widget={soleSelectedWidget} readOnly={readOnly} />
			)}
			{soleSelectedWidget && (
				<HmiWidgetAnimationsPane
					widget={soleSelectedWidget}
					readOnly={readOnly}
				/>
			)}
		</Box>
	);
};

export default HmiCanvas;
