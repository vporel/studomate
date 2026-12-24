"use client";

import HmiPage, {
	HMI_CANVAS_HEIGHT,
	HMI_CANVAS_WIDTH,
} from "@/schemas/hmi/hmi-page.schema";
import { FIT_ZOOM_MIN } from "@/ui/components/hmi/logic/constants";
import getHmiFitZoom from "@/ui/components/hmi/logic/hmi-fit-zoom";
import HmiWidgetItem from "@/ui/components/hmi/view/HmiWidgetItem";
import { Box } from "@mui/material";
import { useEffect, useRef, useState } from "react";

const PADDING = 16;
const noop = () => {};

/** A whole HMI page, scaled to the window, whose widgets can only be operated. */
export default function HmiTabCanvas({
	page,
	onSetVariableValue,
	onTriggerEvent,
}: {
	page: HmiPage;
	onSetVariableValue: (mnemonic: string, value: boolean | number) => void;
	onTriggerEvent: (widgetId: string, eventName: string) => void;
}) {
	const areaRef = useRef<HTMLDivElement>(null);
	const [zoom, setZoom] = useState(1);

	useEffect(() => {
		const area = areaRef.current;
		if (!area || typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(() =>
			setZoom(
				getHmiFitZoom({
					availableWidth: area.clientWidth - 2 * PADDING,
					availableHeight: area.clientHeight - 2 * PADDING,
					minZoom: FIT_ZOOM_MIN,
				}),
			),
		);
		observer.observe(area);
		return () => observer.disconnect();
	}, []);

	return (
		<Box
			ref={areaRef}
			sx={{
				flex: 1,
				minHeight: 0,
				overflow: "auto",
				display: "flex",
				justifyContent: "safe center",
				alignItems: "safe center",
				p: `${PADDING}px`,
			}}
		>
			<Box
				sx={{
					position: "relative",
					overflow: "hidden",
					flexShrink: 0,
					width: HMI_CANVAS_WIDTH * zoom,
					height: HMI_CANVAS_HEIGHT * zoom,
				}}
			>
				<Box
					sx={{
						position: "relative",
						width: HMI_CANVAS_WIDTH,
						height: HMI_CANVAS_HEIGHT,
						backgroundColor: "#fff",
						border: "1px solid #ccc",
						transformOrigin: "top left",
						transform: `scale(${zoom})`,
					}}
				>
					{Object.values(page.widgets).map((widget) => (
						<HmiWidgetItem
							key={widget.id}
							widget={widget}
							isSelected={false}
							isSimulation
							showResizeHandle={false}
							onSetVariableValue={onSetVariableValue}
							onTriggerEvent={onTriggerEvent}
							onDragStart={noop}
							onResizeStart={noop}
							onContextMenu={noop}
						/>
					))}
				</Box>
			</Box>
		</Box>
	);
}
