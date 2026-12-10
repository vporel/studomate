"use client";

import { useProjectContext } from "@/ui/components/projects/ProjectContext";
import { useT } from "@/ui/i18n/useT";
import { ProgramRenderContext } from "@/ui/pdf/drawing/program-scene";
import { useMemo } from "react";

/**
 * Program rendering context for PDF and image export: the labels the program alone doesn't carry
 * (macro-step numbers, name of a jump's target program, static label of an assign/arithmetic/convert block, network
 * heading). Program names are read from the project when the export draws, so this hook doesn't
 * re-render its caller on every project edit.
 */
export default function useLadderRenderContext(): ProgramRenderContext {
	const projectStore = useProjectContext();
	const tBlock = useT("ladderEditor.block");
	const tSectionHeader = useT("ladderEditor.sectionHeader");
	return useMemo(
		() => ({
			programName: (id) => {
				const project = projectStore?.getState().project;
				return project?.ladders[id]?.name ?? project?.grafcets[id]?.name;
			},
			blockStaticLabel: (blockType) =>
				blockType === "assign"
					? tBlock("assignStaticLabel")
					: blockType === "arithmetic"
						? tBlock("arithmeticStaticLabel")
						: blockType === "convert"
							? tBlock("convertStaticLabel")
							: undefined,
			macroNumber: (expansionId) =>
				projectStore?.getState().project?.getGrafcet(expansionId)?.macroNumber,
			sectionHeading: (number, title) =>
				title
					? tSectionHeader("pdfHeadingWithTitle", { number, title })
					: tSectionHeader("pdfHeading", { number }),
		}),
		[projectStore, tBlock, tSectionHeader],
	);
}
