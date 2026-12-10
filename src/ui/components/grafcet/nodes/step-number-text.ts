import type { TextNodeValueCodec } from "./useWithTextNodeValue";

/** Whether `text` can be typed in a step or macro-step number field: digits only, possibly none. */
export function isStepNumberDraft(text: string): boolean {
	return /^\d*$/.test(text);
}

/** The number typed in `text`, `""` when it is empty or not made of digits only. */
export function parseStepNumber(text: string): number | "" {
	const trimmed = text.trim();
	return /^\d+$/.test(trimmed) ? Number(trimmed) : "";
}

export const STEP_NUMBER_CODEC: TextNodeValueCodec = {
	read: (data) => String(data.number),
	write: (text) => ({ number: parseStepNumber(text) }),
};
