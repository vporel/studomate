import Element from "./element.schema";
import { Dimensions } from "./shared-types";
import {
	STEP_HANDLE_SOURCE_SUCCESSOR,
	STEP_HANDLE_SOURCE_SUCCESSOR_TYPES,
	STEP_HANDLE_TARGET_PREDECESSOR,
	STEP_HANDLE_TARGET_PREDECESSOR_TYPES,
} from "./step.schema";
import type { ElementType } from "./element.schema";

export const MACRO_STEP_HANDLES_TO_TYPES: Record<
	string,
	readonly ElementType[]
> = {
	[STEP_HANDLE_TARGET_PREDECESSOR]: STEP_HANDLE_TARGET_PREDECESSOR_TYPES,
	[STEP_HANDLE_SOURCE_SUCCESSOR]: STEP_HANDLE_SOURCE_SUCCESSOR_TYPES,
};

export type MacroStepData = {
	/** Id of the grafcet program holding the expansion. The macro number is carried by it. */
	expansionId: string;
};

export default class MacroStep extends Element<MacroStepData> {
	readonly type = "macro-step";

	static DEFAULT_DIMENSIONS: Dimensions = {
		width: 40,
		height: 40,
	};

	static generateDefaultData(): MacroStepData {
		return { expansionId: "" };
	}
}
