"use client";

import { SyntheticEvent, useState } from "react";
import useProjectPrograms from "../projects/useProjectPrograms";

const DEFAULT_EXPANDED_FOLDERS = [
	"variables",
	"programs",
	"hmi",
	"configuration",
];

/**
 * Expansion state of the explorer tree. A program holding macro expansions is expanded until the
 * user collapses it, including one that gets its first expansion later.
 */
export default function useExplorerExpansion() {
	const programs = useProjectPrograms();
	const [expandedFolders, setExpandedFolders] = useState(
		DEFAULT_EXPANDED_FOLDERS,
	);
	const [collapsedPrograms, setCollapsedPrograms] = useState<string[]>([]);
	const parentIds = programs
		.filter((program, i) => (programs[i + 1]?.depth ?? 0) > program.depth)
		.map((program) => program.id);

	return {
		expandedItems: [
			...expandedFolders,
			...parentIds.filter((id) => !collapsedPrograms.includes(id)),
		],
		onExpandedItemsChange: (_: SyntheticEvent | null, itemIds: string[]) => {
			setExpandedFolders(itemIds.filter((id) => !parentIds.includes(id)));
			setCollapsedPrograms(parentIds.filter((id) => !itemIds.includes(id)));
		},
	};
}
