import StepReferralHelper from "@/schemas/grafcet/helpers/step-referral.helper";
import type { StepReferralKind } from "@/schemas/grafcet/step-referral.schema";
import type { TextNodeValueCodec } from "./useWithTextNodeValue";

/** Characters of a referral label ("5", "M5", "E5", "S5"). */
export const REFERRAL_CHARACTERS = /^[\dMES]$/i;

function buildReferralValueCodec(
	kindField: "targetKind" | "sourceKind",
	numberField: "targetStepNumber" | "sourceStepNumber",
): TextNodeValueCodec {
	return {
		read: (data) =>
			StepReferralHelper.formatLabel(
				data[kindField] as StepReferralKind,
				data[numberField],
			),
		//A text designating nothing empties the referral
		write: (text) => {
			const designation = StepReferralHelper.parseLabel(text);
			return {
				[kindField]: designation?.kind ?? "step",
				[numberField]: designation?.number ?? "",
			};
		},
	};
}

export const SOURCE_REFERRAL_CODEC = buildReferralValueCodec(
	"targetKind",
	"targetStepNumber",
);
export const TARGET_REFERRAL_CODEC = buildReferralValueCodec(
	"sourceKind",
	"sourceStepNumber",
);
