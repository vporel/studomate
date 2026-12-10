"use client";

import Comment from "@/schemas/grafcet/comment.schema";
import { useT } from "@/ui/i18n/useT";
import type { CommentNodeType } from "../nodes/CommentNode";
import NodeSizeProperties from "./NodeSizeProperties";
import PropertyTextField from "@/ui/components/properties/PropertyTextField";
import useElementTextProperty from "./useElementTextProperty";

const toData = (text: string) => ({ text });

export default function CommentProperties({ node }: { node: CommentNodeType }) {
	const t = useT("grafcetEditor.properties");
	const text = useElementTextProperty(node.id, "comment", toData);

	return (
		<>
			<PropertyTextField
				label={t("text")}
				value={node.data.text}
				multiline
				enterBreaksLine
				{...text}
			/>
			<NodeSizeProperties node={node} min={Comment.MIN_DIMENSIONS} />
		</>
	);
}
