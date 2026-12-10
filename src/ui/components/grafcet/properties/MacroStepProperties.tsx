"use client";

import MacroStepHelper from "@/schemas/grafcet/helpers/macro-step.helper";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { useT } from "@/ui/i18n/useT";
import { MenuItem, TextField } from "@mui/material";
import { useMemo } from "react";
import { useGrafcetStore } from "../context/GrafcetContext";
import type { MacroStepNodeType } from "../nodes/MacroStepNode";
import { isStepNumberDraft, parseStepNumber } from "../nodes/step-number-text";
import PropertyTextField from "@/ui/components/properties/PropertyTextField";

export default function MacroStepProperties({
	node,
}: {
	node: MacroStepNodeType;
}) {
	const t = useT("grafcetEditor.properties");
	const workflowManager = useGrafcetStore((state) => state.workflowManager);
	const grafcet = useGrafcetStore((state) => state.grafcet);
	const { expansionId } = node.data;
	const macroNumber = useProjectStore((state) =>
		state.project
			? (MacroStepHelper.getExpansion({ expansionId }, state.project.programs)
					?.macroNumber ?? null)
			: null,
	);
	const programs = useProjectStore((state) => state.project?.programs);
	//The linked expansion first, then those it can be linked to
	const options = useMemo(() => {
		if (!programs) return [];
		const linked = MacroStepHelper.getExpansion({ expansionId }, programs);
		return [
			...(linked ? [linked] : []),
			...MacroStepHelper.getLinkableExpansions(grafcet, programs),
		].map((e) => ({ id: e.id, label: `${e.name} (M${e.macroNumber})` }));
	}, [programs, grafcet, expansionId]);
	const linked = macroNumber !== null;

	return (
		<>
			<PropertyTextField
				label={t("macroNumber")}
				value={String(macroNumber ?? "")}
				disabled={!linked}
				reject={(text) => !isStepNumberDraft(text)}
				onCommit={(text) =>
					workflowManager.setMacroNumber(expansionId, parseStepNumber(text))
				}
			/>
			<TextField
				select
				fullWidth
				size="small"
				label={t("expansion")}
				slotProps={{ inputLabel: { shrink: true } }}
				disabled={options.length === 0}
				value={linked ? expansionId : ""}
				onChange={(e) =>
					workflowManager.updateNodeData(node.id, {
						expansionId: e.target.value,
					})
				}
			>
				{options.map((option) => (
					<MenuItem key={option.id} value={option.id}>
						{option.label}
					</MenuItem>
				))}
			</TextField>
		</>
	);
}
