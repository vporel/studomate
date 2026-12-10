"use client";

import { getStepActivityVariableId } from "@/project-analyser/analysers/grafcet/grafcet-variable-ids";
import StepHelper from "@/schemas/grafcet/helpers/step.helper";
import Step from "@/schemas/grafcet/step.schema";
import { useT } from "@/ui/i18n/useT";
import FlexBox from "@/ui/lib/boxes/FlexBox";
import { Typography } from "@mui/material";
import { useShallow } from "zustand/shallow";
import { useProjectStore } from "../projects/ProjectContext";

/** The entry step first, then the numbered steps in order, the exit step last. */
function compareSteps(a: Step, b: Step): number {
	const rank = ({ data }: Step) =>
		data.macroRole === "entry" ? -1 : data.macroRole === "exit" ? 1 : 0;
	return rank(a) - rank(b) || Number(a.data.number) - Number(b.data.number);
}

function GrafcetRow({ grafcetId }: { grafcetId: string }) {
	const grafcetName = useProjectStore(
		(state) => state.project!.getGrafcet(grafcetId)!.name,
	);
	//"id|label" pairs: strings, so that the shallow comparison holds
	const stepEntries = useProjectStore(
		useShallow((state) => {
			const grafcet = state.project!.getGrafcet(grafcetId)!;
			return Object.values(grafcet.steps)
				.filter(
					(step) => StepHelper.getVariableMnemonic(step, grafcet) !== null,
				)
				.sort(compareSteps)
				.map(
					(step) =>
						`${getStepActivityVariableId(grafcetId, step.data)}|${StepHelper.getLabel(step.data, grafcet.macroNumber)}`,
				);
		}),
	);
	const activeLabels = useProjectStore(
		useShallow((state) =>
			stepEntries.flatMap((entry) => {
				const [variableId, label] = entry.split("|");
				return state.simulationVariablesStates[variableId]?.value === true
					? [label]
					: [];
			}),
		),
	);

	return (
		<FlexBox between centerVertical sx={{ mb: 1, gap: 2 }}>
			<Typography variant="subtitle2">{grafcetName}</Typography>
			<Typography>
				{activeLabels.length > 0 ? activeLabels.join(", ") : "-"}
			</Typography>
		</FlexBox>
	);
}

export default function GrafcetsTabContent() {
	const t = useT("pages.watchTables");
	const grafcetIds = useProjectStore(
		useShallow((state) => Object.keys(state.project!.grafcets)),
	);

	if (grafcetIds.length === 0) {
		return <Typography>{t("noGrafcets")}</Typography>;
	}

	return (
		<>
			{grafcetIds.map((grafcetId) => (
				<GrafcetRow key={grafcetId} grafcetId={grafcetId} />
			))}
		</>
	);
}
