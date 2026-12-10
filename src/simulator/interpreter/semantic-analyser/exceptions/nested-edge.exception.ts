import { ASTNode } from "@/expression-language/ast/nodes/ast-node";
import { EdgeExpressionNode } from "@/expression-language/ast/nodes/expressions";
import SemanticException from "./semantic.exception";

/** The operand of an edge contains an edge (`↑↑a`, `↑(a ET ↓b)`). */
export default class NestedEdgeException extends SemanticException {
	constructor(originNode: EdgeExpressionNode, nestedEdge: ASTNode) {
		super(
			"An edge cannot be applied to an expression containing an edge",
			originNode,
			[nestedEdge],
		);
	}
}
