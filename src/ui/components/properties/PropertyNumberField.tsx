"use client";

import { clamp } from "@/lib/number";
import useCommittedField from "@/ui/lib/hooks/useCommittedField";
import { TextField } from "@mui/material";

/** Number saved on blur or on Enter, brought back within `min` and `max`. */
export default function PropertyNumberField({
	label,
	value,
	onCommit,
	min,
	max,
	disabled = false,
}: {
	label: string;
	value: number;
	onCommit: (value: number) => void;
	min?: number;
	max?: number;
	disabled?: boolean;
}) {
	const field = useCommittedField<number>({
		value,
		onCommit,
		parse: (text) => {
			const n = Number(text);
			return text.trim() === "" || !Number.isFinite(n)
				? null
				: clamp(n, min ?? -Infinity, max ?? Infinity);
		},
	});

	return (
		<TextField
			fullWidth
			size="small"
			type="number"
			label={label}
			disabled={disabled}
			value={field.value}
			onChange={field.onChange}
			onBlur={field.onBlur}
			slotProps={{ htmlInput: { min, max, onKeyDown: field.onKeyDown } }}
		/>
	);
}
