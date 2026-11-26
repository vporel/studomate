import { createRandomId } from "@/ids";
import {
	ArithmeticOperator,
	ComparisonOperator,
} from "@/expression-language/operators";
import { ConvertibleType } from "@/expression-language/conversions";
import { EdgeType } from "@/expression-language/edges";
import { ASTNode } from "../nodes/ast-node";
import {
	ArithmeticExpressionNode,
	ConversionExpressionNode,
	EdgeExpressionNode,
	ComparisonExpressionNode,
	LogicalExpressionNode,
	LogicalOperator,
	UnaryExpressionNode,
	UnaryExpressionOperator,
} from "../nodes/expressions";

export default class ExpressionsBuilder {
	static buildUnaryExpressionNode(
		operator: UnaryExpressionOperator,
		expr: ASTNode,
		position?: number,
	): UnaryExpressionNode {
		return {
			id: createRandomId(),
			type: "UNARY_EXPRESSION",
			operator,
			expr,
			position,
		};
	}

	static buildEdgeExpressionNode(
		edge: EdgeType,
		expr: ASTNode,
		position?: number,
	): EdgeExpressionNode {
		return {
			id: createRandomId(),
			type: "EDGE_EXPRESSION",
			edge,
			expr,
			position,
		};
	}

	static buildConversionExpressionNode(
		sourceType: ConvertibleType | null,
		targetType: ConvertibleType,
		expr: ASTNode,
		position?: number,
	): ConversionExpressionNode {
		return {
			id: createRandomId(),
			type: "CONVERSION_EXPRESSION",
			sourceType,
			targetType,
			expr,
			position,
		};
	}

	static buildArithmeticExpressionNode(
		operator: ArithmeticOperator,
		left: ASTNode,
		right: ASTNode,
		position?: number,
	): ArithmeticExpressionNode {
		return {
			id: createRandomId(),
			type: "ARITHMETIC_EXPRESSION",
			operator,
			left,
			right,
			position,
		};
	}

	static buildComparisonExpressionNode(
		operator: ComparisonOperator,
		left: ASTNode,
		right: ASTNode,
		position?: number,
	): ComparisonExpressionNode {
		return {
			id: createRandomId(),
			type: "COMPARISON_EXPRESSION",
			operator,
			left,
			right,
			position,
		};
	}

	static buildLogicalExpressionNode(
		operator: LogicalOperator,
		left: ASTNode,
		right: ASTNode,
		position?: number,
	): LogicalExpressionNode {
		return {
			id: createRandomId(),
			type: "LOGICAL_EXPRESSION",
			operator,
			left,
			right,
			position,
		};
	}

	static buildChainedLogicalExpressionNode(
		operator: LogicalOperator,
		expressions: ASTNode[],
		position?: number,
	): LogicalExpressionNode {
		if (expressions.length < 2) {
			throw new Error(
				"At least two expressions are required for a chained logical expression.",
			);
		}
		let currentExpr: ASTNode = expressions[0];
		for (let i = 1; i < expressions.length; i++) {
			currentExpr = this.buildLogicalExpressionNode(
				operator,
				currentExpr,
				expressions[i],
				position,
			);
		}
		return currentExpr as LogicalExpressionNode;
	}
}
