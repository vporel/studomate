"use client";

import { Box } from "@mui/material";
import GrafcetTool from "./GrafcetTool";

const LINE_SX = {
	position: "absolute",
	left: 0,
	right: 0,
	borderTop: "1px solid black",
} as const;

const MacroStepTool = () => {
	return (
		<GrafcetTool element={{ type: "macro-step" }}>
			<Box
				sx={{
					width: "30px",
					height: "30px",
					border: "1px solid black",
					borderRadius: "5px",
					position: "relative",
					display: "flex",
					justifyContent: "center",
					alignItems: "center",
				}}
			>
				<Box sx={{ ...LINE_SX, top: "5px" }} />
				M
				<Box sx={{ ...LINE_SX, bottom: "5px" }} />
			</Box>
		</GrafcetTool>
	);
};

export default MacroStepTool;
