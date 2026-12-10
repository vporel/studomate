import { EdgeExpressionNode } from "@/expression-language/ast/nodes/expressions";
import { ExpectedNodeResultType } from "../type-analyser.visitor";
import SemanticException from "./semantic.exception";

export default class InvalidEdgeOperandTypeException extends SemanticException {
	private readonly symbol: string;
	private readonly actualType: ExpectedNodeResultType | "unknown";

	constructor(
		symbol: string,
		actualType: ExpectedNodeResultType | "unknown",
		originNode: EdgeExpressionNode,
	) {
		super(
			`Invalid operand type for edge '${symbol}' : expected boolean, got ${actualType}`,
			originNode,
			[originNode.expr],
		);
		this.symbol = symbol;
		this.actualType = actualType;
	}

	getSymbol(): string {
		return this.symbol;
	}

	getActualType(): ExpectedNodeResultType | "unknown" {
		return this.actualType;
	}
}
