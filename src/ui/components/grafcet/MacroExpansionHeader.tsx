"use client";

import MacroStepHelper from "@/schemas/grafcet/helpers/macro-step.helper";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { useT } from "@/ui/i18n/useT";
import { Box, Link, Typography } from "@mui/material";
import { useShallow } from "zustand/shallow";
import { useGrafcetStore } from "./context/GrafcetContext";
import useOpenMacroExpansion from "./nodes/useOpenMacroExpansion";

/** On the page of a macro expansion: the macro it details, and the grafcet holding it. */
const MacroExpansionHeader = () => {
	const t = useT("grafcetEditor.expansionHeader");
	const grafcetId = useGrafcetStore((state) => state.grafcet.id);
	const isExpansion = useGrafcetStore((state) =>
		state.grafcet.isMacroExpansion(),
	);
	const macroNumber = useGrafcetStore((state) => state.grafcet.macroNumber);
	const owner = useProjectStore(
		useShallow((state) => {
			const project = state.project;
			const expansion = project?.getGrafcet(grafcetId);
			const found =
				expansion && MacroStepHelper.getOwner(expansion, project!.programs);
			return found ? { id: found.id, name: found.name } : null;
		}),
	);
	//Opens any grafcet page
	const openGrafcet = useOpenMacroExpansion();

	if (!isExpansion) return null;

	return (
		<Box
			className="macro-expansion-header"
			sx={{
				display: "flex",
				gap: 1,
				px: 1,
				py: "2px",
				backgroundColor: "white",
				borderBottom: "1px solid lightgray",
			}}
		>
			<Typography variant="body2" sx={{ fontWeight: 600 }}>
				{t("title", { number: String(macroNumber) })}
			</Typography>
			{owner ? (
				<Link
					component="button"
					variant="body2"
					onClick={() => openGrafcet(owner.id)}
				>
					{t("owner", { name: owner.name })}
				</Link>
			) : (
				<Typography variant="body2" color="text.secondary">
					{t("unlinked")}
				</Typography>
			)}
		</Box>
	);
};

export default MacroExpansionHeader;
