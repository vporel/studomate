"use client";

import { LadderRole } from "@/schemas/ladder/ladder.schema";
import { ProgramType } from "@/schemas/program/program.schema";
import { Box, Chip, Typography } from "@mui/material";
import {
	ElementType,
	Fragment,
	ReactNode,
	SyntheticEvent,
	useEffect,
} from "react";
import { useT } from "@/ui/i18n/useT";
import InclinedAccountTreeIcon from "../icons/InclinedAccountTree";
import LadderIcon from "../icons/LadderIcon";
import LadderMainIcon from "../icons/LadderMainIcon";
import CustomTreeItem, { isFromIconContainer } from "../mui/CustomTreeItem";
import { useProjectStore } from "../projects/ProjectContext";
import useProjectPrograms, {
	ProjectProgram,
} from "../projects/useProjectPrograms";
import { ExplorerContextMenuElement } from "./context-menu/explorer-context-menu";
import { ExplorerItemsProps } from "./explorer-items-props";
import {
	ExplorerContextMenuEventsOutGrafcetRename,
	ExplorerContextMenuEventsOutLadderRename,
} from "./context-menu/explorer-context-menu-events";
import { explorerContextMenuEventsOut } from "./context-menu/ExplorerContextMenu";
import {
	LADDER_PROGRAM_DRAG_MIME_TYPE,
	MACRO_EXPANSION_DRAG_MIME_TYPE,
} from "@/ui/drag-mime-types";
import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import { useRenamableTreeItem } from "./useRenamableTreeItem";
import useDeleteProgramWithConfirm from "./useDeleteProgramWithConfirm";
import useCanEditProject from "@/ui/components/projects/useCanEditProject";

/**
 * Icône par type de programme — un grafcet et un ladder partagent le même dossier
 * "Programmes" dans l'explorateur, distingués uniquement par leur icône.
 */
const PROGRAM_ICONS: Record<ProgramType, ElementType> = {
	grafcet: InclinedAccountTreeIcon,
	ladder: LadderIcon,
};

/** Le Main a sa propre icône, quel que soit son nom — c'est le point d'entrée de l'exécution. */
function getProgramIcon(
	programType: ProgramType,
	programRole?: LadderRole,
): ElementType {
	if (programType === "ladder" && programRole === "main") return LadderMainIcon;
	return PROGRAM_ICONS[programType];
}

const TRAILING_CHIP_SX = {
	height: "18px",
	fontSize: "0.65rem",
	"& .MuiChip-label": { px: "6px" },
};

/** The events of a nested expansion bubble up to the items holding it. */
function isOwnEvent(e: SyntheticEvent): boolean {
	return (e.target as Element).closest('[role="treeitem"]') === e.currentTarget;
}

type RenameEvent =
	| ExplorerContextMenuEventsOutGrafcetRename
	| ExplorerContextMenuEventsOutLadderRename;

const ExplorerProgramItem = ({
	programId,
	programName,
	programType,
	programRole,
	macro,
	styles,
	onContextMenu,
	children,
}: ExplorerItemsProps & {
	macro?: ProjectProgram["macro"];
	children?: ReactNode;
	programId: string;
	programName: string;
	programType: ProgramType;
	programRole?: LadderRole;
}) => {
	const grafcetsManager = useProjectStore((state) => state.grafcetsManager);
	const laddersManager = useProjectStore((state) => state.laddersManager);
	const pagesManager = useProjectStore((state) => state.pagesManager);
	const designing = useCanEditProject();
	const excludedFromExecution = useProjectStore(
		(state) =>
			state.project?.getProgram(programId)?.excludedFromExecution ?? false,
	);
	const tExecution = useT("common.programExecution");
	const t = useT("explorer");
	const deleteProgram = useDeleteProgramWithConfirm(programType);
	const { labelMode, startEditing, onDoubleClick, onKeyDown, inputProps } =
		useRenamableTreeItem({
			name: programName,
			designing,
			onRename: (name) =>
				programType === "grafcet"
					? grafcetsManager.renameProgramById(programId, name)
					: laddersManager.renameProgramById(programId, name),
			onDelete: () => deleteProgram(programId),
		});

	useEffect(() => {
		const renameEvent =
			programType === "grafcet" ? "grafcet-rename" : "ladder-rename";
		const handler = (e: RenameEvent) => {
			if (!designing) return;
			const id = "grafcetId" in e ? e.grafcetId : e.ladderId;
			if (id === programId) startEditing();
		};
		explorerContextMenuEventsOut.on(renameEvent, handler as any);
		return () => {
			explorerContextMenuEventsOut.off(renameEvent, handler as any);
		};
	}, [programId, programType, designing, startEditing]);

	const contextMenuElement: ExplorerContextMenuElement =
		programType === "grafcet"
			? { type: "grafcet", grafcetId: programId }
			: { type: "ladder", ladderId: programId };

	//Any expansion can be dragged outside a simulation: the grafcet it is dropped on tells why it
	//cannot be placed there
	const designMode = useProjectStore(
		(state) => state.mode === ProjectMode.DESIGN,
	);
	const draggableAsMacroStep = !!macro && designMode && labelMode !== "edit";
	const expandable = !!children;
	const isChevronEvent = (e: SyntheticEvent) =>
		expandable && isFromIconContainer(e);

	// Un ladder standard peut être référencé par un bloc "appel de programme" (voir BlockNode) :
	// glisser-déposer depuis ce menu vers le canevas d'un ladder. Le Main ne peut pas être appelé
	// (BlockAnalyser le refuserait) et un grafcet n'est pas une cible valide — ni l'un ni l'autre
	// n'est donc glissable. Désactivé aussi pendant l'édition du nom, pour permettre la sélection
	// de texte dans le champ sans déclencher un glisser.
	const draggableAsProgramRef =
		designing &&
		programType === "ladder" &&
		programRole !== "main" &&
		labelMode !== "edit";

	return (
		<CustomTreeItem
			key={programId}
			itemId={programId}
			label={programName}
			labelMode={labelMode}
			IconComponent={getProgramIcon(programType, programRole)}
			trailing={
				(excludedFromExecution || macro) && (
					<Box sx={{ ml: "auto", display: "flex", gap: "4px" }}>
						{macro && (
							<Chip
								label={macro.linked ? `M${macro.number}` : t("unlinkedMacro")}
								size="small"
								variant="outlined"
								sx={TRAILING_CHIP_SX}
							/>
						)}
						{excludedFromExecution && (
							<Chip
								label={tExecution("badge")}
								size="small"
								color="warning"
								variant="outlined"
								sx={TRAILING_CHIP_SX}
							/>
						)}
					</Box>
				)
			}
			styles={styles}
			expandFromIconOnly={expandable}
			draggable={draggableAsProgramRef || draggableAsMacroStep}
			onDragStart={
				draggableAsProgramRef || draggableAsMacroStep
					? (e) => {
							if (!isOwnEvent(e)) return;
							e.dataTransfer.setData(
								draggableAsMacroStep
									? MACRO_EXPANSION_DRAG_MIME_TYPE
									: LADDER_PROGRAM_DRAG_MIME_TYPE,
								programId,
							);
							//Must allow the drop effect the target asks for
							e.dataTransfer.effectAllowed = draggableAsMacroStep
								? "move"
								: "copy";
						}
					: undefined
			}
			onClick={(e) => {
				if (!isOwnEvent(e) || isChevronEvent(e)) return;
				pagesManager.openPage({
					id: programId,
					type: programType,
					title: programName,
				});
			}}
			onDoubleClick={(e) => {
				if (isOwnEvent(e) && !isChevronEvent(e)) onDoubleClick();
			}}
			onKeyDown={onKeyDown}
			inputProps={inputProps}
			onContextMenu={(e) => {
				e.preventDefault();
				e.stopPropagation();
				onContextMenu(e, contextMenuElement);
			}}
		>
			{children}
		</CustomTreeItem>
	);
};

const ExplorerProgramsItems = ({
	styles,
	onContextMenu,
}: ExplorerItemsProps) => {
	const t = useT("explorer");
	const programs = useProjectPrograms();

	/** Renders the programs from `start` that are at `depth`, each holding the deeper ones after it. */
	const renderLevel = (start: number, depth: number): ReactNode[] => {
		const items: ReactNode[] = [];
		for (let i = start; i < programs.length; i++) {
			const program = programs[i];
			if (program.depth < depth) break;
			if (program.depth > depth) continue;
			const children = renderLevel(i + 1, depth + 1);
			items.push(
				<ExplorerProgramItem
					key={program.id}
					programId={program.id}
					programName={program.name}
					programType={program.type}
					programRole={program.role}
					macro={program.macro}
					styles={styles}
					onContextMenu={onContextMenu}
				>
					{children.length > 0 ? children : undefined}
				</ExplorerProgramItem>,
			);
		}
		return items;
	};

	return (
		<Fragment>
			{programs.length === 0 ? (
				<Typography
					sx={{
						padding: "3px 0 3px 33px",
						color: "gray",
						fontSize: "0.8rem",
					}}
				>
					{t("noPrograms")}
				</Typography>
			) : (
				renderLevel(0, 0)
			)}
		</Fragment>
	);
};

export default ExplorerProgramsItems;
