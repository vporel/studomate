"use client";

import {
	BLOCK_DEFINITIONS,
	getExposedVariablesBlockName,
} from "@/schemas/ladder/block-definition";
import {
	COIL_TYPES,
	CONTACT_TYPES,
	CoilType,
	ContactType,
} from "@/schemas/ladder/element.schema";
import { ContextMenuItemType } from "@/ui/lib/context-menu/context-menu";
import { platformShortcut } from "@/ui/lib/platform";
import LadderCopyCutPasteManager from "@/ui/stores/ladder/managers/copy-cut-paste.manager";
import LadderWorkflowManager from "@/ui/stores/ladder/managers/workflow.manager";
import type { LadderToolId } from "@/ui/stores/project/editor-tools";
import { LADDER_CONNECTION_EDGE_TYPE } from "@/ui/utils/ladder/ladder-flow-builder";
import { Edge, Node, OnDelete } from "@xyflow/react";
import { LadderContextMenuElement } from "./ladder-context-menu";
import type { MenuTranslate } from "@/ui/lib/context-menu/context-menu";

const CONTACT_TYPE_KEYS: Record<ContactType, string> = {
	NO: "contactNO",
	NF: "contactNF",
	P: "contactP",
	N: "contactN",
};

const COIL_TYPE_KEYS: Record<CoilType, string> = {
	normal: "coilNormal",
	inverted: "coilInverted",
	set: "coilSet",
	reset: "coilReset",
	rising: "coilRising",
	falling: "coilFalling",
};

/**
 * « Cross-references » for what carries variables: a contact or coil (its variable, matched
 * exactly) or a timer/counter block (`Name.` prefix, gathering `Name.IN`, `Name.Q`… without
 * matching `Name10`; disabled while the name is invalid). `null` for anything else, or when the
 * project cannot show cross-references.
 */
export function crossReferenceMenuItem(
	element: LadderContextMenuElement,
	openCrossReferences: ((variable: string, exact: boolean) => void) | null,
	t: MenuTranslate,
): ContextMenuItemType | null {
	if (!openCrossReferences) return null;
	if (element.type === "contact" || element.type === "coil") {
		return {
			label: t("crossReferences"),
			disabled: !element.data.variable,
			onClick: () => openCrossReferences(element.data.variable, true),
		};
	}
	if (
		element.type === "block" &&
		BLOCK_DEFINITIONS[element.data.blockType].portsAreExposedVariables
	) {
		const blockName = getExposedVariablesBlockName(element.data);
		return {
			label: t("crossReferences"),
			disabled: !blockName,
			onClick: () => openCrossReferences(`${blockName}.`, false),
		};
	}
	return null;
}

export default function nodeOrEdgeContextMenuItems(
	element: LadderContextMenuElement,
	sectionId: string,
	handleDelete: OnDelete,
	copyCutPasteManager: LadderCopyCutPasteManager,
	workflowManager: LadderWorkflowManager,
	openCrossReferences: ((variable: string, exact: boolean) => void) | null,
	isToolAvailable: (id: LadderToolId) => boolean,
	canEdit: boolean,
	t: MenuTranslate,
): ContextMenuItemType[][] {
	const groups: ContextMenuItemType[][] = [];

	if (!canEdit) {
		const item = crossReferenceMenuItem(element, openCrossReferences, t);
		return item ? [[item]] : [];
	}

	if (element.type === "contact") {
		const current = element.data.type;
		groups.push([
			{
				label: t("type"),
				subItems: CONTACT_TYPES.filter(
					(type) => type === current || isToolAvailable(`contact-${type}`),
				).map((type) => ({
					label: t(CONTACT_TYPE_KEYS[type]),
					checked: type === current,
					onClick: () =>
						workflowManager.setContactType(sectionId, element.id, type),
				})),
			},
		]);
	}

	if (element.type === "coil") {
		const current = element.data.type;
		groups.push([
			{
				label: t("type"),
				subItems: COIL_TYPES.filter(
					(type) => type === current || isToolAvailable(`coil-${type}`),
				).map((type) => ({
					label: t(COIL_TYPE_KEYS[type]),
					checked: type === current,
					onClick: () =>
						workflowManager.setCoilType(sectionId, element.id, type),
				})),
			},
		]);
	}

	const crossReferenceItem = crossReferenceMenuItem(
		element,
		openCrossReferences,
		t,
	);
	if (crossReferenceItem) groups.push([crossReferenceItem]);

	groups.push([
		{
			label: t("copy"),
			shortcut: platformShortcut("Ctrl+C", "Cmd+C"),
			onClick: () => copyCutPasteManager.copySelectedElements(),
		},
		{
			label: t("cut"),
			shortcut: platformShortcut("Ctrl+X", "Cmd+X"),
			onClick: () => copyCutPasteManager.cutSelectedElements(),
		},
	]);

	groups.push([
		{
			label: t("delete"),
			onClick: () => {
				if (element.type === LADDER_CONNECTION_EDGE_TYPE) {
					handleDelete({
						nodes: [],
						edges: [{ id: (element as Edge).id } as Edge],
					});
				} else if (element.type !== "pane") {
					handleDelete({
						nodes: [{ id: (element as Node).id } as Node],
						edges: [],
					});
				}
			},
		},
	]);

	return groups;
}
