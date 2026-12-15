"use client";

import Grafcet from "@/schemas/grafcet/grafcet.schema";
import MacroStepHelper from "@/schemas/grafcet/helpers/macro-step.helper";
import StepHelper from "@/schemas/grafcet/helpers/step.helper";
import Program from "@/schemas/program/program.schema";
import type {
	ContextMenuItemType,
	MenuTranslate,
} from "@/ui/lib/context-menu/context-menu";
import GrafcetWorkflowManager from "@/ui/stores/grafcet/managers/workflow.manager";
import { MacroStepNodeType } from "../nodes/MacroStepNode";
import crossReferenceContextMenuItems, {
	OpenCrossReferences,
} from "./cross-reference-context-menu-items";

export default function macroStepContextMenuItems(
	macroStep: MacroStepNodeType,
	t: MenuTranslate,
	{
		canEdit,
		grafcet,
		programs,
		workflowManager,
		openExpansion,
		openCrossReferences,
	}: {
		canEdit: boolean;
		grafcet: Grafcet;
		programs: Record<string, Program>;
		workflowManager: GrafcetWorkflowManager;
		openExpansion: (expansionId: string) => void;
		openCrossReferences: OpenCrossReferences | null;
	},
): ContextMenuItemType[][] {
	const macroNumber = MacroStepHelper.getMacroNumber(macroStep.data, programs);
	const crossReferences = crossReferenceContextMenuItems(
		macroNumber === null ? null : MacroStepHelper.getMacroMnemonic(macroNumber),
		openCrossReferences,
		t,
	);
	const linked = !!MacroStepHelper.getExpansion(macroStep.data, programs);
	const items: ContextMenuItemType[] = [
		{
			label: t("openExpansion"),
			disabled: !linked,
			onClick: () => openExpansion(macroStep.data.expansionId),
		},
	];
	if (!canEdit) return [items, ...crossReferences];

	const linkable = MacroStepHelper.getLinkableExpansions(grafcet, programs);
	items.push(
		{
			label: t("linkExpansion"),
			disabled: linkable.length === 0,
			subItems: linkable.map((expansion) => ({
				label: `${expansion.name} (M${expansion.macroNumber})`,
				onClick: () =>
					workflowManager.updateNodeData(macroStep.id, {
						expansionId: expansion.id,
					}),
			})),
		},
		{
			label: t("addTransition"),
			disabled: StepHelper.hasSuccessor(macroStep.id, grafcet),
			onClick: () => workflowManager.addTransitionAfterStep(macroStep.id),
		},
	);
	return [items, ...crossReferences];
}
