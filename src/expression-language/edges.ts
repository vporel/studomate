export type EdgeType = "rising" | "falling";

/** Same symbols in every dialect (IEC 60848). */
export const EDGE_SYMBOLS: Record<EdgeType, string> = {
	rising: "↑",
	falling: "↓",
};
