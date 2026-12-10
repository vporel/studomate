"use client";

import {
	useProjectContext,
	useProjectStore,
} from "@/ui/components/projects/ProjectContext";
import { getProgramPageData } from "@/ui/stores/project/pages-data";
import { useCallback } from "react";

/** Opens the page of a macro expansion, if the project still has it. */
export default function useOpenMacroExpansion(): (expansionId: string) => void {
	const projectStore = useProjectContext();
	const pagesManager = useProjectStore((state) => state.pagesManager);
	return useCallback(
		(expansionId) => {
			const expansion = projectStore
				?.getState()
				.project?.getGrafcet(expansionId);
			if (expansion) pagesManager.openPage(getProgramPageData(expansion));
		},
		[projectStore, pagesManager],
	);
}
