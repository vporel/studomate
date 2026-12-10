"use client";

import useCommittedField from "@/ui/lib/hooks/useCommittedField";
import { TextField } from "@mui/material";

/**
 * Text property saved on blur, on Enter, or when the field goes away. In a `multiline` field,
 * Shift+Enter breaks the line, and so does Enter when `enterBreaksLine`.
 */
export default function PropertyTextField({
	label,
	value,
	onCommit,
	getError,
	reject,
	multiline = false,
	minRows,
	enterBreaksLine = false,
	disabled = false,
}: {
	label: string;
	value: string;
	onCommit: (text: string) => void;
	/** Error of the text being typed: its message, or `true` to only mark the field. */
	getError?: (text: string) => string | boolean;
	/** A rejected text is dropped, and the saved one restored. */
	reject?: (text: string) => boolean;
	multiline?: boolean;
	minRows?: number;
	enterBreaksLine?: boolean;
	disabled?: boolean;
}) {
	const field = useCommittedField({ value, onCommit, reject });
	const error = getError?.(field.value) || false;

	return (
		<TextField
			fullWidth
			size="small"
			label={label}
			//The label stays above the box, so that an empty field reads as one to fill in
			slotProps={{ inputLabel: { shrink: true } }}
			value={field.value}
			onChange={field.onChange}
			onBlur={field.onBlur}
			onKeyDown={(e) => {
				if (e.key !== "Enter" || e.shiftKey || enterBreaksLine) return;
				e.preventDefault();
				(e.target as HTMLElement).blur();
			}}
			multiline={multiline}
			minRows={minRows}
			maxRows={multiline ? 6 : undefined}
			disabled={disabled}
			error={!!error}
			helperText={typeof error === "string" ? error : undefined}
		/>
	);
}
