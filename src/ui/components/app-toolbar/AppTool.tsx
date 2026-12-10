"use client";

import { Box, Tooltip } from "@mui/material";
import React from "react";

const AppTool = ({
	disabled,
	pressed,
	name,
	label,
	onClick,
	children,
}: {
	disabled?: boolean;
	/** For a tool that switches something on and off. */
	pressed?: boolean;
	name: string;
	label: string;
	onClick?: () => void;
	children: React.ReactElement;
}) => {
	const activate = () => {
		if (!disabled && onClick) {
			onClick();
		}
	};

	return (
		<Tooltip title={label} arrow>
			<Box
				role="button"
				aria-label={label}
				aria-disabled={disabled}
				aria-pressed={pressed}
				tabIndex={0}
				className={`app-toolbar__tool app-toolbar__${name} ${
					disabled ? " app-toolbar__tool--disabled" : ""
				}`}
				onClick={activate}
				onKeyDown={(e) => {
					if (e.key === "Enter" || e.key === " ") {
						e.preventDefault();
						activate();
					}
				}}
				sx={{
					width: "fit-content",
					cursor: disabled ? "not-allowed" : "pointer",
					userSelect: "none",
					textAlign: "center",
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					opacity: disabled ? 0.4 : 1,
					background: pressed ? "rgb(230, 230, 230)" : undefined,
					"&:hover": {
						background: "rgb(240, 240, 240)",
					},
				}}
			>
				{children}
			</Box>
		</Tooltip>
	);
};

export default AppTool;
