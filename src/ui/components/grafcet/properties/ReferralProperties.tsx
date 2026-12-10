"use client";

import StepReferralHelper from "@/schemas/grafcet/helpers/step-referral.helper";
import { useT } from "@/ui/i18n/useT";
import {
	SOURCE_REFERRAL_CODEC,
	TARGET_REFERRAL_CODEC,
} from "../nodes/referral-value-codec";
import type { StepReferralSourceNodeType } from "../nodes/StepReferralSourceNode";
import type { StepReferralTargetNodeType } from "../nodes/StepReferralTargetNode";
import PropertyTextField from "@/ui/components/properties/PropertyTextField";
import useElementTextProperty from "./useElementTextProperty";

export default function ReferralProperties({
	node,
}: {
	node: StepReferralSourceNodeType | StepReferralTargetNodeType;
}) {
	const t = useT("grafcetEditor.properties");
	const isSource = node.type === "step-referral-source";
	const codec = isSource ? SOURCE_REFERRAL_CODEC : TARGET_REFERRAL_CODEC;
	const designation = useElementTextProperty(node.id, node.type, codec.write);

	return (
		<PropertyTextField
			label={t(isSource ? "targetStep" : "sourceStep")}
			value={codec.read(node.data)}
			reject={(text) => StepReferralHelper.parseLabel(text) === null}
			{...designation}
		/>
	);
}
