/**
 * MIME types of the drags whose source and target share no React context, hence the native
 * `DataTransfer`. Their values must stay distinct.
 */

/** A ladder program, from the explorer onto a ladder, to call it. Carries the program id. */
export const LADDER_PROGRAM_DRAG_MIME_TYPE =
	"application/x-studomate-ladder-program-id";

/** A system block, from the library or its toolbar tool onto a ladder. Carries the `blockType`. */
export const LADDER_SYSTEM_BLOCK_DRAG_MIME_TYPE =
	"application/x-studomate-ladder-system-block-type";

/** A macro expansion, from the explorer onto a grafcet. Carries the expansion id. */
export const MACRO_EXPANSION_DRAG_MIME_TYPE =
	"application/x-studomate-macro-expansion-id";
