"use client";

import { Dialect } from "@/expression-language/dialect.enum";
import { EdgeType } from "@/expression-language/edges";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import Transition, {
	TransitionData,
} from "@/schemas/grafcet/transition.schema";
import { getT } from "@/ui/i18n/translateGlobal";
import isTextEntryTarget from "@/ui/lib/is-text-entry-target";
import {
	getReceptivityEdgeInfo,
	setReceptivityEdge,
} from "@/ui/utils/grafcet/receptivity-edge";
import TransitionHelper from "@/schemas/grafcet/helpers/transition.helper";
import { ContextMenuItemType } from "@/ui/lib/context-menu/context-menu";
import { toast } from "react-toastify";
import GrafcetWorkflowManager from "@/ui/stores/grafcet/managers/workflow.manager";
import { TransitionNodeType } from "../nodes/TransitionNode";
import type { MenuTranslate } from "@/ui/lib/context-menu/context-menu";

export default function transitionContextMenuItems(
	transition: TransitionNodeType,
	grafcet: Grafcet,
	workflowManager: GrafcetWorkflowManager,
	t: MenuTranslate,
	{ dialect, canEdit }: { dialect: Dialect; canEdit: boolean },
): ContextMenuItemType[][] {
	const items: ContextMenuItemType[] = [
		{
			label: t("addStep"),
			disabled: TransitionHelper.hasSuccessor(transition.id, grafcet),
			onClick: () => workflowManager.addStepAfterTransition(transition.id),
		},
	];
	if (canEdit)
		items.push(edgeItem(transition.id, grafcet, workflowManager, t, dialect));
	return [items];
}

export const EDGE_CHOICES: { edge: EdgeType | null; labelKey: string }[] = [
	{ edge: null, labelKey: "edgeNone" },
	{ edge: "rising", labelKey: "edgeRising" },
	{ edge: "falling", labelKey: "edgeFalling" },
];

function edgeItem(
	transitionId: string,
	grafcet: Grafcet,
	workflowManager: GrafcetWorkflowManager,
	t: MenuTranslate,
	dialect: Dialect,
): ContextMenuItemType {
	//Read from the grafcet: the node the menu was opened on may predate the last save
	const expression =
		grafcet.getElementByIdAndType<Transition>(transitionId, "transition")?.data
			.expression ?? "";
	const info = getReceptivityEdgeInfo(expression, dialect);
	return {
		label: t("edge"),
		disabled: info === "assignment",
		subItems: EDGE_CHOICES.map(({ edge, labelKey }) => ({
			label: t(labelKey),
			checked: typeof info !== "string" && info.outerEdge === edge,
			onClick: () =>
				applyReceptivityEdge(workflowManager, transitionId, edge, dialect),
		})),
	};
}

export function applyReceptivityEdge(
	workflowManager: GrafcetWorkflowManager,
	transitionId: string,
	edge: EdgeType | null,
	dialect: Dialect,
): void {
	//A receptivity being typed is saved on blur, before the edge is applied to it
	const focused = document.activeElement;
	if (isTextEntryTarget(focused)) (focused as HTMLElement).blur();
	workflowManager.updateNodeData(transitionId, (data) => {
		const { expression } = data as TransitionData;
		const refusal = getRefusalToastKey(expression, edge, dialect);
		if (refusal) toast.error(getT("toasts")(refusal));
		return { expression: setReceptivityEdge(expression, edge, dialect) };
	});
}

/** Message explaining why a choice leaves the receptivity unchanged, if it has to be told. */
function getRefusalToastKey(
	expression: string,
	edge: EdgeType | null,
	dialect: Dialect,
) {
	const info = getReceptivityEdgeInfo(expression, dialect);
	if (info === "empty") return "edgeOnEmptyReceptivity";
	if (info === "unreadable") return "edgeOnUnreadableReceptivity";
	if (info !== "assignment" && edge && info.hasInnerEdge) return "nestedEdge";
	return null;
}
