import Grafcet, {
	GRAFCET_DEFAULT_PAGE_SIZE,
	GRAFCET_MAX_PAGE_SIZE,
} from "@/schemas/grafcet/grafcet.schema";
import { Dimensions, XYPosition } from "@/schemas/grafcet/shared-types";
import { clamp } from "@/lib/number";
import { FLOW_GRID_CELL_WIDTH } from "@/ui/constants";
import { connectionVertices, GRAFCET_PAGE_BORDER } from "./grafcet-utils";

/** A side or a corner of the page, as compass points. */
export type PageResizeDirection =
	"n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** New size of a page, and the offset its content moves by. */
export type PageResize = { size: Dimensions; offset: XYPosition };

export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

/** Area taken by the elements and the links, `null` for an empty grafcet. */
export function getGrafcetContentBounds(grafcet: Grafcet): Bounds | null {
	const points: [number, number][] = [];
	for (const { position, size } of grafcet.getAllElements()) {
		points.push(
			[position.x, position.y],
			[position.x + size.width, position.y + size.height],
		);
	}
	for (const connection of grafcet.connections)
		points.push(...(connectionVertices(grafcet, connection) ?? []));
	if (points.length === 0) return null;
	const xs = points.map(([x]) => x);
	const ys = points.map(([, y]) => y);
	return {
		minX: Math.min(...xs),
		minY: Math.min(...ys),
		maxX: Math.max(...xs),
		maxY: Math.max(...ys),
	};
}

const floorToGrid = (value: number) =>
	Math.floor(value / FLOW_GRID_CELL_WIDTH) * FLOW_GRID_CELL_WIDTH;
const snapToGrid = (value: number) =>
	Math.round(value / FLOW_GRID_CELL_WIDTH) * FLOW_GRID_CELL_WIDTH;

/**
 * One axis of a resize. `drag` is the movement of the dragged side, `leading` being the left or
 * top one. The length changes by whole grid cells, so that moved content stays on the grid, and
 * a side never goes past the content nor takes the page out of `minLength`..`maxLength`.
 */
function resizeAxis(
	length: number,
	minLength: number,
	maxLength: number,
	contentStart: number | undefined,
	contentEnd: number | undefined,
	drag: number,
	leading: boolean,
): { length: number; offset: number } {
	const emptyMargin = leading
		? (contentStart ?? Infinity)
		: length - GRAFCET_PAGE_BORDER - (contentEnd ?? -Infinity);
	const maxShrink = floorToGrid(
		clamp(emptyMargin, 0, Math.max(0, length - minLength)),
	);
	const maxGrowth = floorToGrid(Math.max(0, maxLength - length));
	const growth =
		clamp(snapToGrid(leading ? -drag : drag), -maxShrink, maxGrowth) || 0;
	return { length: length + growth, offset: leading ? growth : 0 };
}

/**
 * The resize obtained by dragging the side or corner `direction` of the page by `drag` pixels.
 * `bounds` are those of the content, to compute once for a whole gesture.
 */
export function resizeGrafcetPage(
	grafcet: Grafcet,
	direction: PageResizeDirection,
	drag: XYPosition,
	bounds: Bounds | null = getGrafcetContentBounds(grafcet),
): PageResize {
	const { width, height } = grafcet.getPageSize();
	const horizontal = resizeAxis(
		width,
		GRAFCET_DEFAULT_PAGE_SIZE.width,
		GRAFCET_MAX_PAGE_SIZE.width,
		bounds?.minX,
		bounds?.maxX,
		/[ew]/.test(direction) ? drag.x : 0,
		direction.includes("w"),
	);
	const vertical = resizeAxis(
		height,
		GRAFCET_DEFAULT_PAGE_SIZE.height,
		GRAFCET_MAX_PAGE_SIZE.height,
		bounds?.minY,
		bounds?.maxY,
		/[ns]/.test(direction) ? drag.y : 0,
		direction.includes("n"),
	);
	return {
		size: { width: horizontal.length, height: vertical.length },
		offset: { x: horizontal.offset, y: vertical.offset },
	};
}

/**
 * The resize giving the page `size` without moving the content: within the same limits as a drag,
 * but not rounded to the grid.
 */
export function resizeGrafcetPageTo(
	grafcet: Grafcet,
	size: Dimensions,
): PageResize {
	const bounds = getGrafcetContentBounds(grafcet);
	const axis = (
		length: number,
		minLength: number,
		maxLength: number,
		contentEnd: number | undefined,
	) =>
		clamp(
			length,
			Math.max(minLength, (contentEnd ?? -Infinity) + GRAFCET_PAGE_BORDER),
			maxLength,
		);
	return {
		size: {
			width: axis(
				size.width,
				GRAFCET_DEFAULT_PAGE_SIZE.width,
				GRAFCET_MAX_PAGE_SIZE.width,
				bounds?.maxX,
			),
			height: axis(
				size.height,
				GRAFCET_DEFAULT_PAGE_SIZE.height,
				GRAFCET_MAX_PAGE_SIZE.height,
				bounds?.maxY,
			),
		},
		offset: { x: 0, y: 0 },
	};
}

/** How far the content has to move back on one axis to hold in `length`, `null` if it cannot. */
function offsetToFit(
	length: number,
	contentStart: number,
	contentEnd: number,
): number | null {
	const overflow = contentEnd - (length - GRAFCET_PAGE_BORDER);
	if (overflow <= 0) return 0;
	const shift =
		Math.ceil(overflow / FLOW_GRID_CELL_WIDTH) * FLOW_GRID_CELL_WIDTH;
	return shift <= contentStart ? -shift : null;
}

/**
 * The resize bringing the page back to its default size, moving the content if needed. `null`
 * when the page already has this size or the content is too large for it.
 */
export function getDefaultPageReset(grafcet: Grafcet): PageResize | null {
	const current = grafcet.getPageSize();
	const size = { ...GRAFCET_DEFAULT_PAGE_SIZE };
	if (current.width === size.width && current.height === size.height)
		return null;
	const bounds = getGrafcetContentBounds(grafcet);
	if (!bounds) return { size, offset: { x: 0, y: 0 } };
	const x = offsetToFit(size.width, bounds.minX, bounds.maxX);
	const y = offsetToFit(size.height, bounds.minY, bounds.maxY);
	return x === null || y === null ? null : { size, offset: { x, y } };
}
