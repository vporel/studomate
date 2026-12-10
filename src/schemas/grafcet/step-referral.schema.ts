import Element from "./element.schema";
import { Dimensions } from "./shared-types";

/**
 * What a referral designates by its number: an ordinary step, a macro-step, or the entry or exit
 * step of the expansion holding the referral.
 */
export type StepReferralKind = "step" | "macro" | "macro-entry" | "macro-exit";

export default abstract class StepReferral<DataType> extends Element<DataType> {
	static DEFAULT_DIMENSIONS: Dimensions = {
		width: 40,
		height: 40,
	};
}
