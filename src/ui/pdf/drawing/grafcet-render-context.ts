/** What a grafcet drawing needs from the rest of the project. */
export type GrafcetRenderContext = {
	/** The number of the macro detailed by an expansion, to label its macro-step. */
	macroNumber?: (expansionId: string) => number | "" | undefined;
};
