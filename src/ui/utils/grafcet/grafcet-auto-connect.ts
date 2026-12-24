import { clamp } from "@/lib/number";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import Element, { ElementType } from "@/schemas/grafcet/element.schema";
import {
	ACTION_HANDLE_SOURCE_NEXT,
	ACTION_HANDLE_TARGET_PREDECESSOR,
} from "@/schemas/grafcet/action.schema";
import ActionHelper from "@/schemas/grafcet/helpers/action.helper";
import {
	STEP_HANDLE_SOURCE_SUCCESSOR,
	STEP_HANDLE_TARGET_PREDECESSOR,
} from "@/schemas/grafcet/step.schema";
import { STEP_REFERRAL_SOURCE_HANDLE_TARGET_PREDECESSOR } from "@/schemas/grafcet/step-referral-source.schema";
import { STEP_REFERRAL_TARGET_HANDLE_SOURCE_SUCCESSOR } from "@/schemas/grafcet/step-referral-target.schema";
import {
	TRANSITION_HANDLE_SOURCE_SUCCESSOR,
	TRANSITION_HANDLE_TARGET_PREDECESSOR,
} from "@/schemas/grafcet/transition.schema";
import { Dimensions, XYPosition } from "@/schemas/grafcet/shared-types";
import StepHelper from "@/schemas/grafcet/helpers/step.helper";
import {
	JUNCTION_HANDLE_PIVOT,
	JunctionData,
} from "@/schemas/grafcet/junction.schema";
import { Box, bottom, centerX, centerY, right } from "./grafcet-geometry";
import grafcetHandlePosition from "./grafcet-handle-position";

/**
 * Maximum gap, in px, between a placed element and its neighbour for them to be linked. A gap is
 * positive when the elements are apart and negative when they overlap; an overlap is corrected
 * back to a gap of 0.
 */
export const AUTO_CONNECT_GAP_TOLERANCE = 20;

/** Maximum offset, in px, between the centres of two elements for them to count as aligned. */
export const AUTO_CONNECT_ALIGN_TOLERANCE = 10;

/**
 * Maximum horizontal gap, in px, between a placed action and the step or action on its left for
 * them to be linked, apart or overlapping.
 */
export const ACTION_AUTO_CONNECT_X_TOLERANCE = 30;

export type PlacedElement = {
	id: string;
	type: ElementType;
	position: XYPosition;
	size: Dimensions;
};

export type AutoConnection = {
	source: { type: ElementType; id: string; handle: string };
	target: { type: ElementType; id: string; handle: string };
};

export type AutoPlacement = {
	connections: AutoConnection[];
	/** Position of the placed element once any overlap with a linked neighbour is removed. */
	position: XYPosition;
};

type Neighbour = { element: Element<any>; gap: number };

/** A neighbour and the handle of it the placed element can be linked to, at abscissa `x`. */
type PortNeighbour = Neighbour & { handle: string; x: number };

const SUCCESSOR_HANDLES: Partial<Record<ElementType, string>> = {
	step: STEP_HANDLE_SOURCE_SUCCESSOR,
	"macro-step": STEP_HANDLE_SOURCE_SUCCESSOR,
	transition: TRANSITION_HANDLE_SOURCE_SUCCESSOR,
	"step-referral-target": STEP_REFERRAL_TARGET_HANDLE_SOURCE_SUCCESSOR,
};

const PREDECESSOR_HANDLES: Partial<Record<ElementType, string>> = {
	step: STEP_HANDLE_TARGET_PREDECESSOR,
	"macro-step": STEP_HANDLE_TARGET_PREDECESSOR,
	transition: TRANSITION_HANDLE_TARGET_PREDECESSOR,
	"step-referral-source": STEP_REFERRAL_SOURCE_HANDLE_TARGET_PREDECESSOR,
};

/** Types an element can be linked to when it is placed below them (their successor to its predecessor). */
const TYPES_ABOVE: Partial<Record<ElementType, readonly ElementType[]>> = {
	step: [
		"transition",
		"step-referral-target",
		"junction-and-start",
		"junction-or-end",
	],
	"macro-step": [
		"transition",
		"step-referral-target",
		"junction-and-start",
		"junction-or-end",
	],
	transition: ["step", "macro-step", "junction-and-end", "junction-or-start"],
	"step-referral-source": [
		"transition",
		"junction-and-start",
		"junction-or-end",
	],
};

/** Types an element can be linked to when it is placed above them (its successor to their predecessor). */
const TYPES_BELOW: Partial<Record<ElementType, readonly ElementType[]>> = {
	step: ["transition", "junction-and-end", "junction-or-start"],
	"macro-step": ["transition", "junction-and-end", "junction-or-start"],
	transition: [
		"step",
		"macro-step",
		"step-referral-source",
		"junction-and-start",
		"junction-or-end",
	],
	"step-referral-target": ["step", "macro-step"],
};

/** Handles on the bottom side of an element: the ones an element placed below it links to. */
function bottomHandles(element: Element<any>): string[] {
	switch (element.type) {
		case "junction-and-start":
		case "junction-or-start":
			return (element.data as JunctionData).branchesOrder;
		case "junction-and-end":
		case "junction-or-end":
			return [JUNCTION_HANDLE_PIVOT];
		default:
			return [SUCCESSOR_HANDLES[element.type as ElementType]!];
	}
}

/** Handles on the top side of an element: the ones an element placed above it links to. */
function topHandles(element: Element<any>): string[] {
	switch (element.type) {
		case "junction-and-start":
		case "junction-or-start":
			return [JUNCTION_HANDLE_PIVOT];
		case "junction-and-end":
		case "junction-or-end":
			return (element.data as JunctionData).branchesOrder;
		default:
			return [PREDECESSOR_HANDLES[element.type as ElementType]!];
	}
}

function nearest<T extends Neighbour>(candidates: T[]): T | undefined {
	let best: T | undefined;
	for (const candidate of candidates) {
		if (!best || Math.abs(candidate.gap) < Math.abs(best.gap)) best = candidate;
	}
	return best;
}

const isWithinTolerance = ({ gap }: Neighbour) =>
	gap >= -AUTO_CONNECT_GAP_TOLERANCE && gap <= AUTO_CONNECT_GAP_TOLERANCE;

function isHandleFree(grafcet: Grafcet, id: string, handle: string): boolean {
	return grafcet.getConnectionsByElementIdAndHandle(id, handle).length === 0;
}

/**
 * Vertical shift that brings the gap to every given neighbour into [0, tolerance], as small as
 * possible. `gap` is signed in the direction of the shift: moving the placed element by `dy`
 * changes the gap above by `+dy` and the gap below by `-dy`.
 * Returns null when no shift satisfies all the neighbours.
 */
function shiftForNeighbours(
	gapAbove: number | undefined,
	gapBelow: number | undefined,
): number | null {
	let lo = -Infinity;
	let hi = Infinity;
	if (gapAbove !== undefined) {
		lo = Math.max(lo, -gapAbove);
		hi = Math.min(hi, AUTO_CONNECT_GAP_TOLERANCE - gapAbove);
	}
	if (gapBelow !== undefined) {
		lo = Math.max(lo, gapBelow - AUTO_CONNECT_GAP_TOLERANCE);
		hi = Math.min(hi, gapBelow);
	}
	if (lo > hi) return null;
	return clamp(0, lo, hi);
}

/**
 * A step, a transition or a step referral placed above or below an element it can be linked to,
 * junction pivots and branches included.
 */
function computeVerticalPlacement(
	placed: PlacedElement,
	grafcet: Grafcet,
): AutoPlacement {
	/** Free handles of the elements of those types that are aligned with the placed element, the best aligned first. */
	const alignedPorts = (
		types: readonly ElementType[] | undefined,
		handlesOf: (element: Element<any>) => string[],
		gapTo: (element: Element<any>) => number,
	): PortNeighbour[] =>
		(types ?? [])
			.flatMap((type) => grafcet.getElementsByType<Element<any>>(type))
			.flatMap((element) =>
				handlesOf(element).map((handle) => ({
					element,
					handle,
					x: grafcetHandlePosition(element, handle)[0],
					gap: gapTo(element),
				})),
			)
			.filter(
				(port) =>
					Math.abs(port.x - centerX(placed)) <= AUTO_CONNECT_ALIGN_TOLERANCE &&
					isWithinTolerance(port) &&
					isHandleFree(grafcet, port.element.id, port.handle),
			)
			.sort(
				(a, b) =>
					Math.abs(a.x - centerX(placed)) - Math.abs(b.x - centerX(placed)),
			);
	const placedPredecessor = PREDECESSOR_HANDLES[placed.type];
	const placedSuccessor = SUCCESSOR_HANDLES[placed.type];

	const above =
		placedPredecessor && isHandleFree(grafcet, placed.id, placedPredecessor)
			? nearest(
					alignedPorts(
						TYPES_ABOVE[placed.type],
						bottomHandles,
						(e) => placed.position.y - bottom(e),
					).filter((port) => centerY(port.element) < centerY(placed)),
				)
			: undefined;
	let below =
		placedSuccessor && isHandleFree(grafcet, placed.id, placedSuccessor)
			? nearest(
					alignedPorts(
						TYPES_BELOW[placed.type],
						topHandles,
						(e) => e.position.y - bottom(placed),
					).filter((port) => centerY(port.element) > centerY(placed)),
				)
			: undefined;

	let dy = shiftForNeighbours(above?.gap, below?.gap);
	if (dy === null && above && below) {
		//The space between both neighbours is too small: the element sticks to the one above and
		//overlaps the one below without being linked to it.
		below = undefined;
		dy = shiftForNeighbours(above.gap, undefined);
	}

	const connections: AutoConnection[] = [];
	if (above)
		connections.push({
			source: {
				type: above.element.type as ElementType,
				id: above.element.id,
				handle: above.handle,
			},
			target: {
				type: placed.type,
				id: placed.id,
				handle: placedPredecessor!,
			},
		});
	if (below)
		connections.push({
			source: {
				type: placed.type,
				id: placed.id,
				handle: placedSuccessor!,
			},
			target: {
				type: below.element.type as ElementType,
				id: below.element.id,
				handle: below.handle,
			},
		});
	//The element is centred on the handle of the nearest linked neighbour (the one above when equally near).
	const reference =
		above && below
			? Math.abs(below.gap) < Math.abs(above.gap)
				? below
				: above
			: (above ?? below);
	return {
		connections,
		position: {
			x: reference
				? placed.position.x + reference.x - centerX(placed)
				: placed.position.x,
			y: placed.position.y + (dy ?? 0),
		},
	};
}

/** Whether no action other than the placed one overlaps it once moved to `position`. */
function isFreeForAction(
	position: XYPosition,
	placed: PlacedElement,
	grafcet: Grafcet,
): boolean {
	return grafcet
		.getElementsByType<Element<any>>("action")
		.every(
			(action) =>
				action.id === placed.id ||
				action.position.x >= position.x + placed.size.width ||
				right(action) <= position.x ||
				action.position.y >= position.y + placed.size.height ||
				bottom(action) <= position.y,
		);
}

/**
 * An action placed to the right of a step, or to the right of an action activated by a step. An
 * action has a single incoming link, so at most one step is chosen: the nearest one.
 * - Against an action: the placed action is chained at the end of that action's chain (right
 *   after it when nothing is chained to it yet), flush against it, when no other action is in the
 *   way there.
 * - Otherwise, and against a step: it is linked to the step when it has no action yet, else
 *   chained after the last action of the chain of the step's rightmost action, flush against that
 *   rightmost action.
 */
function computeActionPlacement(
	placed: PlacedElement,
	grafcet: Grafcet,
): AutoPlacement {
	const none: AutoPlacement = { connections: [], position: placed.position };
	if (!isHandleFree(grafcet, placed.id, ACTION_HANDLE_TARGET_PREDECESSOR))
		return none;

	const isAligned = (e: Box) =>
		Math.abs(centerY(e) - centerY(placed)) <= AUTO_CONNECT_ALIGN_TOLERANCE;
	const gapTo = (e: Box) => placed.position.x - right(e);
	const isWithinXTolerance = ({ gap }: Neighbour) =>
		Math.abs(gap) <= ACTION_AUTO_CONNECT_X_TOLERANCE;
	const stepOf = (actionId: string) => {
		try {
			return ActionHelper.getStep(actionId, grafcet);
		} catch {
			return null;
		}
	};

	type ActionNeighbour = Neighbour & { stepId: string };
	const candidates: ActionNeighbour[] = [];
	for (const step of grafcet.getElementsByType<Element<any>>("step")) {
		const candidate = { element: step, gap: gapTo(step), stepId: step.id };
		if (isAligned(step) && isWithinXTolerance(candidate))
			candidates.push(candidate);
	}
	for (const action of grafcet.getElementsByType<Element<any>>("action")) {
		if (action.id === placed.id || !isAligned(action)) continue;
		const step = stepOf(action.id);
		if (!step) continue;
		const candidate = {
			element: action,
			gap: gapTo(action),
			stepId: step.id,
		};
		if (isWithinXTolerance(candidate)) candidates.push(candidate);
	}

	const chosen = nearest(candidates) as ActionNeighbour | undefined;
	if (!chosen) return none;
	const placement = (
		source: AutoConnection["source"],
		position: XYPosition,
	): AutoPlacement => ({
		connections: [
			{
				source,
				target: {
					type: "action",
					id: placed.id,
					handle: ACTION_HANDLE_TARGET_PREDECESSOR,
				},
			},
		],
		position,
	});

	if (chosen.element.type === "action") {
		const anchor =
			ActionHelper.getChainFrom(chosen.element.id, grafcet).at(-1) ??
			chosen.element;
		const position = { x: right(anchor), y: anchor.position.y };
		if (isFreeForAction(position, placed, grafcet))
			return placement(
				{ type: "action", id: anchor.id, handle: ACTION_HANDLE_SOURCE_NEXT },
				position,
			);
	}
	return placement(
		StepHelper.getNextActionLinkSource(chosen.stepId, grafcet),
		StepHelper.getNextActionPosition(chosen.stepId, grafcet),
	);
}

/**
 * Links to create when an element is dropped from the toolbar or has just been moved: a step, a
 * transition or a step referral against the elements above and below it that it can be linked to
 * (step ↔ transition, transition → step referral source, step referral target → step, and the
 * pivot or branches of a junction), an action against the step (or an action activated by a step)
 * on its left. Only free handles are used, so existing links are
 * never replaced. The position of the element is corrected once it is linked: for a step and a
 * transition, the gap along the linking axis is brought to 0 when the elements overlap and the
 * centers are aligned on the other axis; an action takes the place the "add action" menu entry
 * would give it.
 */
export default function computeAutoConnections(
	placed: PlacedElement,
	grafcet: Grafcet,
): AutoPlacement {
	switch (placed.type) {
		case "step":
		case "macro-step":
		case "transition":
		case "step-referral-source":
		case "step-referral-target":
			return computeVerticalPlacement(placed, grafcet);
		case "action":
			return computeActionPlacement(placed, grafcet);
		default:
			return { connections: [], position: placed.position };
	}
}
