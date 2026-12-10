"use client";

import type {
	Bounds,
	PageResize,
} from "@/ui/utils/grafcet/grafcet-page-resize";
import {
	getGrafcetContentBounds,
	PageResizeDirection,
	resizeGrafcetPage,
} from "@/ui/utils/grafcet/grafcet-page-resize";
import { Box, SxProps, Theme } from "@mui/material";
import { PointerEvent, useEffect, useRef, useState } from "react";
import { useGrafcetStore } from "../context/GrafcetContext";

const THICKNESS = 10;
const CORNER = 14;
const SIDE = { position: "absolute", zIndex: 5, touchAction: "none" } as const;
const horizontalSide = { left: 0, right: 0, height: THICKNESS };
const verticalSide = { top: 0, bottom: 0, width: THICKNESS };
const corner = { width: CORNER, height: CORNER, zIndex: 6 };

const HANDLES: Record<PageResizeDirection, SxProps<Theme>> = {
	n: { ...SIDE, ...horizontalSide, top: -THICKNESS / 2, cursor: "ns-resize" },
	s: {
		...SIDE,
		...horizontalSide,
		bottom: -THICKNESS / 2,
		cursor: "ns-resize",
	},
	w: { ...SIDE, ...verticalSide, left: -THICKNESS / 2, cursor: "ew-resize" },
	e: { ...SIDE, ...verticalSide, right: -THICKNESS / 2, cursor: "ew-resize" },
	nw: {
		...SIDE,
		...corner,
		top: -CORNER / 2,
		left: -CORNER / 2,
		cursor: "nwse-resize",
	},
	ne: {
		...SIDE,
		...corner,
		top: -CORNER / 2,
		right: -CORNER / 2,
		cursor: "nesw-resize",
	},
	sw: {
		...SIDE,
		...corner,
		bottom: -CORNER / 2,
		left: -CORNER / 2,
		cursor: "nesw-resize",
	},
	se: {
		...SIDE,
		...corner,
		bottom: -CORNER / 2,
		right: -CORNER / 2,
		cursor: "nwse-resize",
	},
};

type Preview = PageResize & { pointer: { x: number; y: number } };

/**
 * Handles on the sides and corners of the page. A drag only shows the outline of the future page,
 * applied on release.
 */
export default function GrafcetPageResizeHandles({ zoom }: { zoom: number }) {
	const grafcet = useGrafcetStore((state) => state.grafcet);
	const workflowManager = useGrafcetStore((state) => state.workflowManager);
	const [preview, setPreview] = useState<Preview | null>(null);
	const [dragging, setDragging] = useState(false);
	const drag = useRef<{
		direction: PageResizeDirection;
		x: number;
		y: number;
		bounds: Bounds | null;
	} | null>(null);

	const resizeAt = (event: PointerEvent): PageResize | null =>
		drag.current &&
		resizeGrafcetPage(
			grafcet,
			drag.current.direction,
			{
				x: (event.clientX - drag.current.x) / zoom,
				y: (event.clientY - drag.current.y) / zoom,
			},
			drag.current.bounds,
		);

	const start =
		(direction: PageResizeDirection) => (event: PointerEvent<HTMLElement>) => {
			if (event.button !== 0) return;
			event.preventDefault();
			event.currentTarget.setPointerCapture?.(event.pointerId);
			drag.current = {
				direction,
				x: event.clientX,
				y: event.clientY,
				bounds: getGrafcetContentBounds(grafcet),
			};
			setDragging(true);
		};
	const move = (event: PointerEvent) => {
		const resize = resizeAt(event);
		if (resize)
			setPreview({
				...resize,
				pointer: { x: event.clientX, y: event.clientY },
			});
	};
	const cancel = () => {
		drag.current = null;
		setDragging(false);
		setPreview(null);
	};
	const finish = (event: PointerEvent) => {
		const resize = resizeAt(event);
		cancel();
		if (resize) workflowManager.resizePage(resize);
	};

	useEffect(() => {
		if (!dragging) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			event.preventDefault();
			drag.current = null;
			setDragging(false);
			setPreview(null);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [dragging]);

	return (
		<>
			{(Object.keys(HANDLES) as PageResizeDirection[]).map((direction) => (
				<Box
					key={direction}
					data-page-resize-handle={direction}
					sx={HANDLES[direction]}
					onPointerDown={start(direction)}
					onPointerMove={move}
					onPointerUp={finish}
					onPointerCancel={cancel}
				/>
			))}
			{preview && (
				<>
					<Box
						data-testid="page-resize-outline"
						sx={{
							position: "absolute",
							zIndex: 4,
							pointerEvents: "none",
							border: "2px dashed",
							borderColor: "primary.main",
						}}
						style={{
							left: -preview.offset.x * zoom,
							top: -preview.offset.y * zoom,
							width: preview.size.width * zoom,
							height: preview.size.height * zoom,
						}}
					/>
					<Box
						sx={{
							position: "fixed",
							zIndex: "tooltip",
							pointerEvents: "none",
							px: 1,
							borderRadius: 1,
							bgcolor: "grey.800",
							color: "common.white",
							typography: "caption",
						}}
						style={{
							left: preview.pointer.x + 12,
							top: preview.pointer.y + 12,
						}}
					>
						{preview.size.width} × {preview.size.height}
					</Box>
				</>
			)}
		</>
	);
}
