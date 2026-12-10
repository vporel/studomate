"use client";

import type { GrafcetNodeType } from "../flow/grafcet-nodes-definitions";
import ActionProperties from "./ActionProperties";
import CommentProperties from "./CommentProperties";
import JunctionProperties from "./JunctionProperties";
import MacroStepProperties from "./MacroStepProperties";
import ReferralProperties from "./ReferralProperties";
import StepProperties from "./StepProperties";
import TransitionProperties from "./TransitionProperties";

export default function GrafcetElementProperties({
	node,
}: {
	node: GrafcetNodeType;
}) {
	switch (node.type) {
		case "step":
			return <StepProperties node={node} />;
		case "transition":
			return <TransitionProperties node={node} />;
		case "action":
			return <ActionProperties node={node} />;
		case "comment":
			return <CommentProperties node={node} />;
		case "macro-step":
			return <MacroStepProperties node={node} />;
		case "step-referral-source":
		case "step-referral-target":
			return <ReferralProperties node={node} />;
		case "junction-and-start":
		case "junction-and-end":
		case "junction-or-start":
		case "junction-or-end":
			return <JunctionProperties node={node} />;
	}
}
