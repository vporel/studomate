"use client";

import FolderIcon from "@/ui/components/icons/FolderIcon";
import { Box } from "@mui/material";
import { SimpleTreeView } from "@mui/x-tree-view";
import React, { useMemo, useRef } from "react";
import { useT } from "@/ui/i18n/useT";
import CustomTreeItem, { CustomTreeItemStyles } from "../mui/CustomTreeItem";
import ExplorerHeader from "./ExplorerHeader";
import ExplorerProgramsItems from "./ExplorerProgramsItems";
import ExplorerSystemBlockInstancesItems from "./ExplorerSystemBlockInstancesItems";
import ExplorerSystemBlocksItems from "./ExplorerSystemBlocksItems";
import ExplorerVariablesItems from "./ExplorerVariablesItems";
import ExplorerHmiItems from "./ExplorerHmiItems";
import ExplorerConfigurationItems from "./ExplorerConfigurationItems";
import ExplorerContextMenu from "./context-menu/ExplorerContextMenu";
import { ExplorerContextMenuElement } from "./context-menu/explorer-context-menu";
import useContextMenuState from "@/ui/lib/context-menu/useContextMenuState";
import { useProjectStore } from "../projects/ProjectContext";
import useExplorerExpansion from "./useExplorerExpansion";

export const treeItemStyles: CustomTreeItemStyles = {
	root: {
		userSelect: "none",
	},
	label: {
		fontSize: "0.85rem",
	},
	icon: {
		fontSize: "1.1rem",
	},
	input: {
		fontSize: "0.85rem",
		height: "20px",
	},
};

const Explorer = ({ style }: { style?: React.CSSProperties }) => {
	const t = useT("explorer");
	const explorerRef = useRef<HTMLDivElement>(null);
	const expansion = useExplorerExpansion();
	const project = useProjectStore((state) => state.project);
	const onLadder = useProjectStore(
		(state) => state.activeScopeType === "ladder",
	);
	const hasSystemBlockInstances = useMemo(
		() =>
			Object.values(project?.ladders ?? {}).some(
				(ladder) =>
					ladder.getBlockElements("timer").length > 0 ||
					ladder.getBlockElements("counter").length > 0,
			),
		[project],
	);
	const {
		visible: contextMenuVisible,
		element: contextMenuElement,
		position: contextMenuPosition,
		openContextMenu,
		closeContextMenu,
	} = useContextMenuState<ExplorerContextMenuElement>(explorerRef, {
		type: "pane",
	});

	return (
		<Box
			ref={explorerRef}
			className="explorer"
			data-tour="explorer"
			style={{
				height: "100%",
				width: "100%",
				backgroundColor: "rgb(250, 250, 250)",
				...style,
			}}
			onContextMenu={(e) => {
				e.preventDefault();
				openContextMenu(e, { type: "pane" });
			}}
		>
			<ExplorerHeader />
			<SimpleTreeView aria-label={t("ariaLabel")} {...expansion}>
				<CustomTreeItem
					itemId="configuration"
					label={t("sections.configuration")}
					IconComponent={FolderIcon}
					styles={treeItemStyles}
				>
					<ExplorerConfigurationItems styles={treeItemStyles} />
				</CustomTreeItem>
				<CustomTreeItem
					itemId="variables"
					label={t("sections.variables")}
					IconComponent={FolderIcon}
					styles={treeItemStyles}
				>
					<ExplorerVariablesItems
						styles={treeItemStyles}
						onContextMenu={openContextMenu}
					/>
				</CustomTreeItem>
				<CustomTreeItem
					itemId="programs"
					label={t("sections.programs")}
					IconComponent={FolderIcon}
					styles={treeItemStyles}
					onContextMenu={(e) => {
						e.preventDefault();
						e.stopPropagation();
						openContextMenu(e, { type: "programs-folder" });
					}}
				>
					<ExplorerProgramsItems
						styles={treeItemStyles}
						onContextMenu={openContextMenu}
					/>
				</CustomTreeItem>
				{hasSystemBlockInstances && (
					<CustomTreeItem
						itemId="system-block-instances"
						label={t("sections.blockInstances")}
						IconComponent={FolderIcon}
						styles={treeItemStyles}
					>
						<ExplorerSystemBlockInstancesItems
							styles={treeItemStyles}
							onContextMenu={openContextMenu}
						/>
					</CustomTreeItem>
				)}
				{onLadder && (
					<CustomTreeItem
						itemId="system-blocks"
						label={t("sections.systemBlocks")}
						IconComponent={FolderIcon}
						styles={treeItemStyles}
					>
						<ExplorerSystemBlocksItems styles={treeItemStyles} />
					</CustomTreeItem>
				)}
				<CustomTreeItem
					itemId="hmi"
					data-tour="hmiPages"
					label={t("sections.hmi")}
					IconComponent={FolderIcon}
					styles={treeItemStyles}
					onContextMenu={(e) => {
						e.preventDefault();
						e.stopPropagation();
						openContextMenu(e, { type: "hmi-folder" });
					}}
				>
					<ExplorerHmiItems
						styles={treeItemStyles}
						onContextMenu={openContextMenu}
					/>
				</CustomTreeItem>
			</SimpleTreeView>
			{explorerRef.current && (
				<ExplorerContextMenu
					visible={contextMenuVisible}
					element={contextMenuElement}
					position={contextMenuPosition}
					onClose={closeContextMenu}
					explorerWidth={window.innerWidth}
					explorerHeight={window.innerHeight}
				/>
			)}
		</Box>
	);
};

export default Explorer;
