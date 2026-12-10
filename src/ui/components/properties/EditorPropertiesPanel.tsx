"use client";

import { Box, BoxProps } from "@mui/material";

/** Column on the right of an editor, holding the properties of what is being edited. */
export default function EditorPropertiesPanel({ sx, ...props }: BoxProps) {
	return (
		<Box
			component="aside"
			{...props}
			sx={[
				{
					width: 300,
					flexShrink: 0,
					display: "flex",
					flexDirection: "column",
					minHeight: 0,
					m: "10px",
					overflow: "auto",
					backgroundColor: "white",
					border: "1px solid lightgray",
					borderRadius: 1,
				},
				...(Array.isArray(sx) ? sx : [sx]),
			]}
		/>
	);
}
