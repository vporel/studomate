import { ASTNode } from "@/expression-language/ast/nodes/ast-node";
import { TimerStringDeclarationNode } from "@/expression-language/ast/nodes/blocks";
import SemanticException from "./semantic.exception";

export default class EdgeInTimerInputException extends SemanticException {
	constructor(originNode: TimerStringDeclarationNode, edge: ASTNode) {
		super("The input of a timer cannot contain an edge", originNode, [edge]);
	}
}
