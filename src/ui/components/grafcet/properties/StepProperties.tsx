"use client";

import StepHelper from "@/schemas/grafcet/helpers/step.helper";
import { useT } from "@/ui/i18n/useT";
import { Checkbox, FormControlLabel, TextField } from "@mui/material";
import { useGrafcetStore } from "../context/GrafcetContext";
import type { StepNodeType } from "../nodes/StepNode";
import PropertyTextField from "@/ui/components/properties/PropertyTextField";
import { isStepNumberDraft, parseStepNumber } from "../nodes/step-number-text";
import useElementTextProperty from "./useElementTextProperty";

const toData = (text: string) => ({ number: parseStepNumber(text) });

export default function StepProperties({ node }: { node: StepNodeType }) {
	const t = useT("grafcetEditor.properties");
	const tMenu = useT("grafcetEditor.menu");
	const workflowManager = useGrafcetStore((state) => state.workflowManager);
	const macroNumber = useGrafcetStore((state) => state.grafcet.macroNumber);
	const number = useElementTextProperty(node.id, "step", toData);

	//The entry and exit steps of an expansion take their number from the macro, and are never initial
	if (StepHelper.isEntryOrExit(node.data))
		return (
			<TextField
				fullWidth
				size="small"
				disabled
				label={t("number")}
				value={StepHelper.getLabel(node.data, macroNumber)}
			/>
		);

	return (
		<>
			<PropertyTextField
				label={t("number")}
				value={String(node.data.number)}
				reject={(text) => !isStepNumberDraft(text)}
				{...number}
			/>
			<FormControlLabel
				control={
					<Checkbox
						size="small"
						checked={StepHelper.isInitial(node.data)}
						onChange={(e) =>
							workflowManager.updateNodeData(node.id, {
								initial: e.target.checked,
							})
						}
					/>
				}
				label={tMenu("initialStep")}
			/>
		</>
	);
}
