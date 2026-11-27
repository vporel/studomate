import { EDGE_SYMBOLS, EdgeType } from "@/expression-language/edges";
import Action, {
	ActionExecutionMode,
	STORED_ACTION_LETTERS,
} from "@/schemas/grafcet/action.schema";
import Element from "@/schemas/grafcet/element.schema";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import { JunctionData } from "@/schemas/grafcet/junction.schema";
import MacroStep from "@/schemas/grafcet/macro-step.schema";
import { StepData } from "@/schemas/grafcet/step.schema";
import { StepReferralSourceData } from "@/schemas/grafcet/step-referral-source.schema";
import { StepReferralTargetData } from "@/schemas/grafcet/step-referral-target.schema";
import StepHelper from "@/schemas/grafcet/helpers/step.helper";
import StepReferralHelper from "@/schemas/grafcet/helpers/step-referral.helper";
import { GrafcetRenderContext } from "./grafcet-render-context";
import {
	GRAFCET_PAGE_DIMENSIONS,
	getHandleConnectionLinePoints,
} from "@/ui/utils/grafcet/grafcet-utils";
import { DrawOp, Scene } from "@/ui/lib/drawing/draw-op";
import getEdgeArrowPolygon, {
	canCarryEdgeArrow,
} from "@/ui/utils/grafcet/grafcet-edge-arrow";
import grafcetHandlePosition from "./grafcet-handle-position";
import { framePage } from "@/ui/lib/drawing/scene-geometry";
import { estimateTextWidth, wrapText } from "@/ui/lib/drawing/text-layout";

const MARGIN = 12;
const STROKE = 2;
const NODE_STROKE = 1.5;
const CONNECTION_STROKE = 2;
const TEXT_SIZE = 13;
const EDGE_SYMBOLS_PATTERN = new RegExp(
	`([${EDGE_SYMBOLS.rising}${EDGE_SYMBOLS.falling}])`,
);
/** Demi-largeur de la barre d'une transition (cf. `TransitionNode` : 25px centrés). */
const TRANSITION_BAR_HALF = 12.5;

/** Arrows are drawn as lines: the PDF standard fonts have no `↑` nor `↓` glyph. */
function edgeArrowOps(
	x: number,
	top: number,
	height: number,
	edge: EdgeType,
	strokeWidth: number,
): DrawOp[] {
	const headWidth = height * 0.3;
	const headHeight = height * 0.43;
	const tipY = edge === "rising" ? top : top + height;
	const headBaseY = edge === "rising" ? tipY + headHeight : tipY - headHeight;
	return [
		{ op: "line", x1: x, y1: top, x2: x, y2: top + height, strokeWidth },
		{
			op: "polyline",
			points: [
				[x - headWidth, headBaseY],
				[x, tipY],
				[x + headWidth, headBaseY],
			],
			strokeWidth,
		},
	];
}

/** Width reserved for an edge arrow within a text, and its height, relative to the font size. */
const TEXT_ARROW_WIDTH_RATIO = 0.65;
const TEXT_ARROW_HEIGHT_RATIO = 0.8;
const TEXT_ARROW_STROKE = 1.1;

/** A line of text vertically centered on `y`, in which the edge symbols are drawn as arrows. */
function receptivityTextOps(text: string, x: number, y: number): DrawOp[] {
	const ops: DrawOp[] = [];
	let cursor = x;
	for (const part of text.split(EDGE_SYMBOLS_PATTERN)) {
		const edge = (Object.keys(EDGE_SYMBOLS) as EdgeType[]).find(
			(key) => EDGE_SYMBOLS[key] === part,
		);
		if (edge) {
			const width = TEXT_SIZE * TEXT_ARROW_WIDTH_RATIO;
			const height = TEXT_SIZE * TEXT_ARROW_HEIGHT_RATIO;
			ops.push(
				...edgeArrowOps(
					cursor + width / 2,
					y - height / 2,
					height,
					edge,
					TEXT_ARROW_STROKE,
				),
			);
			cursor += width;
			continue;
		}
		//SVG strips the leading spaces of a text: they only move the cursor
		const content = part.trimStart();
		cursor += estimateTextWidth(
			part.slice(0, part.length - content.length),
			TEXT_SIZE,
		);
		if (content) {
			ops.push({
				op: "text",
				x: cursor,
				y,
				text: content,
				fontSize: TEXT_SIZE,
				align: "left",
				baseline: "middle",
			});
			cursor += estimateTextWidth(content, TEXT_SIZE);
		}
	}
	return ops;
}

/** Coordonnées absolues du tracé d'une connexion (extrémités = handles, coudes = `data.points`). */
function connectionVertices(
	grafcet: Grafcet,
	connection: Grafcet["connections"][number],
): [number, number][] | null {
	const source = grafcet.getElementById(connection.source.id);
	const target = grafcet.getElementById(connection.target.id);
	if (!source || !target) return null;
	const s = grafcetHandlePosition(source, connection.source.handle);
	const t = grafcetHandlePosition(target, connection.target.handle);
	if (connection.data?.points?.length) {
		return [s, ...connection.data.points, t];
	}
	return getHandleConnectionLinePoints(
		connection.source.handle,
		s[0],
		s[1],
		t[0],
		t[1],
	);
}

/** Inset, in px, of the two horizontal lines of a macro-step. */
const MACRO_STEP_LINE_OFFSET = 7;

function macroStepOps(
	macroStep: MacroStep,
	{ macroNumber }: GrafcetRenderContext,
): DrawOp[] {
	const { x, y } = macroStep.position;
	const { width: w, height: h } = macroStep.size;
	const line = (lineY: number): DrawOp => ({
		op: "line",
		x1: x,
		y1: lineY,
		x2: x + w,
		y2: lineY,
		strokeWidth: 1,
	});
	return [
		{
			op: "rect",
			x,
			y,
			w,
			h,
			rx: 5,
			fill: "#ffffff",
			strokeWidth: NODE_STROKE,
		},
		line(y + MACRO_STEP_LINE_OFFSET),
		line(y + h - MACRO_STEP_LINE_OFFSET),
		{
			op: "text",
			x: x + w / 2,
			y: y + h / 2,
			text: `M${macroNumber?.(macroStep.data.expansionId) ?? ""}`,
			fontSize: 14,
			align: "center",
			baseline: "middle",
		},
	];
}

function stepOps(
	step: Element<StepData>,
	expansionNumber: number | "",
): DrawOp[] {
	const { x, y } = step.position;
	const { width: w, height: h } = step.size;
	const ops: DrawOp[] = [
		{
			op: "rect",
			x,
			y,
			w,
			h,
			rx: 5,
			fill: "#ffffff",
			strokeWidth: NODE_STROKE,
		},
	];
	if (step.data.initial) {
		ops.push({
			op: "rect",
			x: x + 3,
			y: y + 3,
			w: w - 6,
			h: h - 6,
			rx: 3,
			strokeWidth: NODE_STROKE,
		});
	}
	ops.push({
		op: "text",
		x: x + w / 2,
		y: y + h / 2,
		text: StepHelper.getLabel(step.data, expansionNumber),
		fontSize: 16,
		align: "center",
		baseline: "middle",
	});
	return ops;
}

function transitionOps(transition: Element<{ expression: string }>): DrawOp[] {
	const { x, y } = transition.position;
	const { width: w, height: h } = transition.size;
	const cx = x + w / 2;
	const midY = y + h / 2;
	const ops: DrawOp[] = [
		// Ligne de liaison verticale continue traversant la transition, + barre centrée.
		{
			op: "line",
			x1: cx,
			y1: y,
			x2: cx,
			y2: y + h,
			strokeWidth: CONNECTION_STROKE,
		},
		{
			op: "line",
			x1: cx - TRANSITION_BAR_HALF,
			y1: midY,
			x2: cx + TRANSITION_BAR_HALF,
			y2: midY,
			strokeWidth: STROKE,
		},
	];
	const expression = transition.data.expression.split("\n").join(" ");
	if (expression) {
		ops.push(
			...receptivityTextOps(expression, cx + TRANSITION_BAR_HALF + 6, midY),
		);
	}
	return ops;
}

function actionOps(action: Action): DrawOp[] {
	const { x, y } = action.position;
	const { width: w, height: h } = action.size;
	const ops: DrawOp[] = [
		{ op: "rect", x, y, w, h, rx: 5, fill: "#ffffff", strokeWidth: STROKE },
	];
	const lines = wrapText(action.data.expression, w - 16, TEXT_SIZE).filter(
		(l) => l !== "",
	);
	const lineHeight = TEXT_SIZE * 1.25;
	const startY = y + h / 2 - ((lines.length - 1) * lineHeight) / 2;
	lines.forEach((line, i) => {
		ops.push({
			op: "text",
			x: x + 8,
			y: startY + i * lineHeight,
			text: line,
			fontSize: TEXT_SIZE,
			align: "left",
			baseline: "middle",
		});
	});
	ops.push(...actionModeOps(action));
	return ops;
}

/** IEC 60848 markers of an action: arrow of an action on activation or deactivation, letter of
 * a stored one. Placed as in `ActionNode`. */
function actionModeOps(action: Action): DrawOp[] {
	const { x, y } = action.position;
	const { width: w } = action.size;
	switch (action.data.executionMode) {
		case ActionExecutionMode.RISING_EDGE:
			return edgeArrowOps(x + 15, y - 15, 15, "rising", 1);
		case ActionExecutionMode.FALLING_EDGE:
			return edgeArrowOps(x + 15, y - 15, 15, "falling", 1);
		case ActionExecutionMode.SET:
		case ActionExecutionMode.RESET: {
			const letter = STORED_ACTION_LETTERS[action.data.executionMode]!;
			return [
				{
					op: "rect",
					x: x + w - 25,
					y: y - 15,
					w: 20,
					h: 20,
					rx: 4,
					fill: "#ffffff",
					strokeWidth: 1,
				},
				{
					op: "text",
					x: x + w - 15,
					y: y - 5,
					text: letter,
					fontSize: TEXT_SIZE,
					align: "center",
					baseline: "middle",
				},
			];
		}
		default:
			return [];
	}
}

function commentOps(comment: Element<{ text: string }>): DrawOp[] {
	const { x, y } = comment.position;
	const { width: w, height: h } = comment.size;
	const ops: DrawOp[] = [
		{
			op: "rect",
			x,
			y,
			w,
			h,
			rx: 5,
			fill: "#ffffff",
			strokeWidth: 1,
			dash: [4, 3],
		},
	];
	const lineHeight = TEXT_SIZE * 1.3;
	wrapText(comment.data.text ?? "", w - 10, TEXT_SIZE).forEach((line, i) => {
		ops.push({
			op: "text",
			x: x + 5,
			y: y + 6 + i * lineHeight,
			text: line,
			fontSize: TEXT_SIZE,
			align: "left",
			baseline: "top",
		});
	});
	return ops;
}

function referralOps(
	element: Element<Partial<StepReferralSourceData & StepReferralTargetData>>,
	direction: "source" | "target",
): DrawOp[] {
	const { x, y } = element.position;
	const { width: w, height: h } = element.size;
	const cx = x + w / 2;
	// Chevron toujours orienté vers le bas (sens du flux). Un tenant (`source`) reçoit la liaison
	// par le haut : trait puis chevron puis numéro dessous. Un aboutissant (`target`) émet vers le
	// bas : numéro puis chevron puis trait jusqu'au bas.
	const chevronY = direction === "source" ? y + h - 20 : y + 20;
	const downChevron: DrawOp = {
		op: "polyline",
		points: [
			[cx - 5, chevronY - 4],
			[cx, chevronY + 4],
			[cx + 5, chevronY - 4],
		],
		strokeWidth: 1.5,
	};
	const label =
		direction === "source"
			? StepReferralHelper.formatLabel(
					element.data.targetKind ?? "step",
					element.data.targetStepNumber,
				)
			: StepReferralHelper.formatLabel(
					element.data.sourceKind ?? "step",
					element.data.sourceStepNumber,
				);
	if (direction === "source") {
		return [
			{ op: "line", x1: cx, y1: y, x2: cx, y2: chevronY, strokeWidth: 1.5 },
			downChevron,
			{
				op: "text",
				x: cx,
				y: y + h - 2,
				text: label,
				fontSize: 14,
				align: "center",
				baseline: "alphabetic",
			},
		];
	}
	return [
		{
			op: "text",
			x: cx,
			y: y + 10,
			text: label,
			fontSize: 14,
			align: "center",
			baseline: "middle",
		},
		downChevron,
		{ op: "line", x1: cx, y1: chevronY, x2: cx, y2: y + h, strokeWidth: 1.5 },
	];
}

function junctionOps(
	junction: Element<JunctionData>,
	kind: "and" | "or",
	side: "start" | "end",
): DrawOp[] {
	const { x, y } = junction.position;
	const { height: h } = junction.size;
	const data = junction.data;
	const positions = [
		data.pivotPosition,
		...data.branchesOrder.map((id) => data.branches[id]?.position ?? 0),
	];
	const barY = y + h / 2;
	const x1 = x + Math.min(...positions);
	const x2 = x + Math.max(...positions);
	const ops: DrawOp[] = [];
	const bar = (offset: number): DrawOp => ({
		op: "line",
		x1,
		y1: barY + offset,
		x2,
		y2: barY + offset,
		strokeWidth: STROKE,
	});
	if (kind === "and") {
		ops.push(bar(-2), bar(2));
	} else {
		ops.push(bar(0));
	}
	// Antennes : du pivot et de chaque branche vers la barre.
	const pivotHandleY = side === "start" ? y : y + h;
	ops.push({
		op: "line",
		x1: x + data.pivotPosition,
		y1: pivotHandleY,
		x2: x + data.pivotPosition,
		y2: barY,
		strokeWidth: STROKE,
	});
	const branchHandleY = side === "start" ? y + h : y;
	for (const id of data.branchesOrder) {
		const bx = x + (data.branches[id]?.position ?? 0);
		ops.push({
			op: "line",
			x1: bx,
			y1: branchHandleY,
			x2: bx,
			y2: barY,
			strokeWidth: STROKE,
		});
	}
	return ops;
}

/**
 * Drawing of a single element, at its position in the grafcet. `expansionNumber` labels the entry
 * and exit steps of a macro expansion.
 */
export function elementOps(
	element: Element<unknown>,
	context: GrafcetRenderContext = {},
	expansionNumber: number | "" = "",
): DrawOp[] {
	switch (element.type) {
		case "step":
			return stepOps(element as never, expansionNumber);
		case "macro-step":
			return macroStepOps(element as MacroStep, context);
		case "transition":
			return transitionOps(element as never);
		case "action":
			return actionOps(element as Action);
		case "comment":
			return commentOps(element as never);
		case "step-referral-source":
			return referralOps(element as never, "source");
		case "step-referral-target":
			return referralOps(element as never, "target");
		case "junction-and-start":
			return junctionOps(element as never, "and", "start");
		case "junction-and-end":
			return junctionOps(element as never, "and", "end");
		case "junction-or-start":
			return junctionOps(element as never, "or", "start");
		case "junction-or-end":
			return junctionOps(element as never, "or", "end");
	}
	return [];
}

/** Scène de dessin d'un grafcet, recadrée sur son contenu (voir `frameScene`). */
export default function grafcetToScene(
	grafcet: Grafcet,
	context: GrafcetRenderContext = {},
): Scene {
	const ops: DrawOp[] = [];

	for (const connection of grafcet.connections) {
		const vertices = connectionVertices(grafcet, connection);
		if (vertices) {
			ops.push({
				op: "polyline",
				points: vertices.map(([x, y]) => [x, y]),
				strokeWidth: CONNECTION_STROKE,
			});
			const arrow = canCarryEdgeArrow(
				connection.source.type,
				connection.target.type,
			)
				? getEdgeArrowPolygon(vertices)
				: null;
			if (arrow)
				ops.push({
					op: "path",
					d: `M ${arrow[0].join(" ")} L ${arrow[1].join(" ")} L ${arrow[2].join(" ")} Z`,
					stroke: "#000000",
					strokeWidth: 1,
					fill: "#000000",
				});
		}
	}

	for (const element of grafcet.getAllElements()) {
		ops.push(...elementOps(element, context, grafcet.macroNumber));
	}

	return framePage(
		ops,
		GRAFCET_PAGE_DIMENSIONS.width,
		GRAFCET_PAGE_DIMENSIONS.height,
		MARGIN,
	);
}
