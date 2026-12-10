import { ASTNode } from "@/expression-language/ast/nodes/ast-node";
import {
	CounterDownPart,
	CounterNode,
	TimerNode,
	TimerStringDeclarationNode,
} from "@/expression-language/ast/nodes/blocks";
import { IfControlNode } from "@/expression-language/ast/nodes/controls";
import {
	ArithmeticExpressionNode,
	ComparisonExpressionNode,
	ConversionExpressionNode,
	EdgeExpressionNode,
	LogicalExpressionNode,
	UnaryExpressionNode,
} from "@/expression-language/ast/nodes/expressions";
import { IdentifierNode } from "@/expression-language/ast/nodes/identifiers";
import { isSystemVariableName } from "@/schemas/variable/system-variables";
import {
	BooleanNode,
	NumberNode,
	StringNode,
} from "@/expression-language/ast/nodes/literals";
import { AssignStatementNode } from "@/expression-language/ast/nodes/statements";
import { BaseVisitor } from "@/expression-language/ast/visitors/base.visitor";
import { Environment } from "../environment/environment";
import FinderVisitor from "@/expression-language/ast/visitors/finder.visitor";
import { EDGE_SYMBOLS } from "@/expression-language/edges";
import InvalidEdgeOperandTypeException from "./exceptions/invalid-edge-operand-type.exception";
import EdgeInTimerInputException from "./exceptions/edge-in-timer-input.exception";
import NestedEdgeException from "./exceptions/nested-edge.exception";
import AssignmentToConstantException from "./exceptions/assignment-to-constant.exception";
import AssignmentToSystemVariableException from "./exceptions/assignment-to-system-variable.exception";
import IncompatibleOperandsTypesException from "./exceptions/incompatible-operands-types.exception";
import InputIdentifierAssignmentException from "./exceptions/input-identifier-assignment.exception";
import InvalidAssignmentTargetException from "./exceptions/invalid-assignment-target.exception";
import InvalidBinaryExprOperandTypeException from "./exceptions/invalid-binary-expr-operand-type.exception";
import InvalidControlConditionTypeException from "./exceptions/invalid-control-condition-type.exception";
import InvalidCounterControlTypeException from "./exceptions/invalid-counter-control-type.exception";
import InvalidCounterCurrentValueNodeException from "./exceptions/invalid-counter-current-value-node.exception";
import InvalidCounterCurrentValueTypeException from "./exceptions/invalid-counter-current-value-type.exception";
import InvalidCounterInputTypeException from "./exceptions/invalid-counter-input-type.exception";
import InvalidCounterLastInputNodeException from "./exceptions/invalid-counter-last-input-node.exception";
import InvalidCounterLastInputTypeException from "./exceptions/invalid-counter-last-input-type.exception";
import InvalidCounterOutputNodeException from "./exceptions/invalid-counter-output-node.exception";
import InvalidCounterOutputTypeException from "./exceptions/invalid-counter-output-type.exception";
import InvalidCounterPresetValueTypeException from "./exceptions/invalid-counter-preset-value-type.exception";
import InvalidTimerElapsedTimeNodeException from "./exceptions/invalid-timer-elapsed-time-node.exception";
import InvalidTimerElapsedTimeTypeException from "./exceptions/invalid-timer-elapsed-time-type.exception";
import InvalidTimerInputTypeException from "./exceptions/invalid-timer-input-type.exception";
import InvalidTimerLastInputNodeException from "./exceptions/invalid-timer-last-input-node.exception";
import InvalidTimerLastInputTypeException from "./exceptions/invalid-timer-last-input-type.exception";
import InvalidTimerOutputNodeException from "./exceptions/invalid-timer-output-node.exception";
import InvalidTimerOutputTypeException from "./exceptions/invalid-timer-output-type.exception";
import InvalidTimerPresetTimeTypeException from "./exceptions/invalid-timer-preset-time-type.exception";
import InvalidUnaryExprOperandTypeException from "./exceptions/invalid-unary-expr-operand-type.exception";
import UnauthorizedNodeException from "./exceptions/unauthorized-node.exception";
import UnknownIdentifierException from "./exceptions/unknown-identifier.exception";
import BitStringArithmeticException from "./exceptions/bit-string-arithmetic.exception";
import BitStringBlockOperandException, {
	BlockNumericOperand,
} from "./exceptions/bit-string-block-operand.exception";
import ConstantOutOfRangeException from "./exceptions/constant-out-of-range.exception";
import ExplicitConversionRequiredException from "./exceptions/explicit-conversion-required.exception";
import IncompatibleNumericTypesException from "./exceptions/incompatible-numeric-types.exception";
import InvalidConversionArgumentException from "./exceptions/invalid-conversion-argument.exception";
import NumericTypeAnalyserVisitor from "./numeric-type-analyser.visitor";
import {
	arithmeticResultType,
	isBitStringType,
	isConstantOutOfRange,
	isImplicitlyAssignable,
	NumericType,
	TypedNumber,
	unifyNumericTypes,
} from "./numeric-typing";
import {
	isConversionSupported,
	isConvertibleType,
} from "@/expression-language/conversions";
import TypeAnalyserVisitor, {
	ExpectedNodeResultType,
} from "./type-analyser.visitor";

export type SemanticAnalyserOptions = {
	/**
	 * If specified, the visitor will throw an error if it encounters a node of one of the specified types
	 */
	unauthorizedNodes?: ASTNode["type"][];
};

export default class SemanticAnalyserVisitor extends BaseVisitor<void> {
	private env: Environment;
	private typeAnalyser: TypeAnalyserVisitor;
	private numericTypeAnalyser: NumericTypeAnalyserVisitor;
	private unauthorizedNodes: ASTNode["type"][];

	constructor(environment: Environment, options?: SemanticAnalyserOptions) {
		super();
		this.env = environment;
		this.typeAnalyser = new TypeAnalyserVisitor(environment);
		this.numericTypeAnalyser = new NumericTypeAnalyserVisitor(environment);
		this.unauthorizedNodes = options?.unauthorizedNodes || [];
	}

	private checkUnauthorizedNode(node: ASTNode): void {
		if (this.unauthorizedNodes.includes(node.type)) {
			throw new UnauthorizedNodeException(node.type, node);
		}
	}

	visit(node: ASTNode): void {
		this.checkUnauthorizedNode(node);
		super.visit(node);
	}

	protected visitIdentifierNode(node: IdentifierNode): void {
		if (!this.env.existsVariableWithName(node.value))
			throw new UnknownIdentifierException(node);
	}

	protected visitBooleanNode(_node: BooleanNode): void {
		// nothing to check for boolean literals
	}

	protected visitNumberNode(_node: NumberNode): void {
		// nothing to check for number literals
	}

	protected visitStringNode(_node: StringNode): void {
		// nothing to check for string literals
	}

	protected visitUnaryExpressionNode(node: UnaryExpressionNode): void {
		const operandType = this.typeAnalyser.visit(node.expr);
		switch (node.operator) {
			case "NOT":
				if (operandType !== "boolean") {
					throw new InvalidUnaryExprOperandTypeException(
						"NOT",
						"boolean",
						operandType,
						node,
					);
				}
				break;
			case "-": {
				if (operandType !== "number") {
					throw new InvalidUnaryExprOperandTypeException(
						"-",
						"number",
						operandType,
						node,
					);
				}
				const numericType = this.numericTypeAnalyser.visit(node.expr).type;
				if (isBitStringType(numericType))
					throw new BitStringArithmeticException("-", numericType, node);
				break;
			}
		}
		this.visit(node.expr);
	}

	/** Left operand first, then right: the first one of the wrong type is the one reported. */
	private expectOperandsType(
		node:
			| ArithmeticExpressionNode
			| ComparisonExpressionNode
			| LogicalExpressionNode,
		expected: "number" | "boolean",
		leftType: ExpectedNodeResultType | "unknown",
		rightType: ExpectedNodeResultType | "unknown",
	): void {
		if (leftType !== expected) {
			throw new InvalidBinaryExprOperandTypeException(
				node.operator,
				"left",
				expected,
				leftType,
				node,
			);
		}
		if (rightType !== expected) {
			throw new InvalidBinaryExprOperandTypeException(
				node.operator,
				"right",
				expected,
				rightType,
				node,
			);
		}
	}

	protected visitEdgeExpressionNode(node: EdgeExpressionNode): void {
		const [nestedEdge] = new FinderVisitor("EDGE_EXPRESSION").visit(node.expr);
		if (nestedEdge) throw new NestedEdgeException(node, nestedEdge);
		const operandType = this.typeAnalyser.visit(node.expr);
		if (operandType !== "boolean") {
			throw new InvalidEdgeOperandTypeException(
				EDGE_SYMBOLS[node.edge],
				operandType,
				node,
			);
		}
		this.visit(node.expr);
	}

	protected visitArithmeticExpressionNode(
		node: ArithmeticExpressionNode,
	): void {
		// Check that both operands are numbers
		const leftOperandType = this.typeAnalyser.visit(node.left);
		const rightOperandType = this.typeAnalyser.visit(node.right);
		this.expectOperandsType(node, "number", leftOperandType, rightOperandType);
		this.visit(node.left);
		this.visit(node.right);

		const left = this.numericTypeAnalyser.visit(node.left);
		const right = this.numericTypeAnalyser.visit(node.right);
		for (const operand of [left, right]) {
			if (isBitStringType(operand.type))
				throw new BitStringArithmeticException(
					node.operator,
					operand.type,
					node,
				);
		}
		if (arithmeticResultType(node.operator, left, right) === null)
			this.throwIncompatibleOperands(node, left, right);
	}

	/** Two numeric operands that no implicit conversion reconciles: a constant out of the range
	 * of the other operand's type is reported as such, anything else as a type mismatch. */
	private throwIncompatibleOperands(
		node: ArithmeticExpressionNode | ComparisonExpressionNode,
		left: TypedNumber,
		right: TypedNumber,
	): never {
		if (left.value !== undefined && isConstantOutOfRange(left, right.type))
			throw new ConstantOutOfRangeException(left.value, right.type, node.left);
		if (right.value !== undefined && isConstantOutOfRange(right, left.type))
			throw new ConstantOutOfRangeException(right.value, left.type, node.right);
		throw new IncompatibleNumericTypesException(
			node.operator,
			left.type,
			right.type,
			node,
		);
	}

	protected visitConversionExpressionNode(
		node: ConversionExpressionNode,
	): void {
		this.visit(node.expr);
		const nativeType = this.typeAnalyser.visit(node.expr);
		if (nativeType !== "number") {
			throw new InvalidConversionArgumentException(
				node.targetType,
				node.sourceType,
				nativeType === "void" ? "unknown" : nativeType,
				node,
			);
		}
		const argument = this.numericTypeAnalyser.visit(node.expr);
		if (node.sourceType !== null) {
			if (!isImplicitlyAssignable(argument, node.sourceType))
				throw new InvalidConversionArgumentException(
					node.targetType,
					node.sourceType,
					argument.type,
					node,
				);
			return;
		}
		if (
			argument.type !== "ANY_NUM" &&
			!(
				isConvertibleType(argument.type) &&
				isConversionSupported(argument.type, node.targetType)
			)
		)
			throw new InvalidConversionArgumentException(
				node.targetType,
				null,
				argument.type,
				node,
			);
	}

	protected visitComparisonExpressionNode(
		node: ComparisonExpressionNode,
	): void {
		const leftType = this.typeAnalyser.visit(node.left);
		const rightType = this.typeAnalyser.visit(node.right);
		if (leftType !== rightType) {
			throw new IncompatibleOperandsTypesException(
				node.operator,
				leftType as ExpectedNodeResultType,
				rightType as ExpectedNodeResultType,
				node,
			);
		}
		if (leftType === "number") {
			const left = this.numericTypeAnalyser.visit(node.left);
			const right = this.numericTypeAnalyser.visit(node.right);
			const mixesTimeWithNonTime =
				(left.type === "TIME") !== (right.type === "TIME") &&
				left.type !== "ANY_NUM" &&
				right.type !== "ANY_NUM";
			if (mixesTimeWithNonTime || unifyNumericTypes(left, right) === null)
				this.throwIncompatibleOperands(node, left, right);
		}
		if (node.operator !== "=" && node.operator !== "!=") {
			// For comparison operators other than equality and inequality, check that both operands are numbers
			this.expectOperandsType(node, "number", leftType, rightType);
		}
		this.visit(node.left);
		this.visit(node.right);
	}

	protected visitLogicalExpressionNode(node: LogicalExpressionNode): void {
		const leftType = this.typeAnalyser.visit(node.left);
		const rightType = this.typeAnalyser.visit(node.right);
		// Check that both operands are boolean
		this.expectOperandsType(node, "boolean", leftType, rightType);
		this.visit(node.left);
		this.visit(node.right);
	}

	protected visitAssignStatementNode(node: AssignStatementNode): void {
		if (node.left.type !== "IDENTIFIER") {
			throw new InvalidAssignmentTargetException(node);
		}
		if (isSystemVariableName(node.left.value)) {
			throw new AssignmentToSystemVariableException(node);
		}
		if (this.env.isConstantByName(node.left.value)) {
			throw new AssignmentToConstantException(node);
		}
		const identifierDirection = this.env.getVariableDirectionByName(
			node.left.value,
		);
		if (identifierDirection === "IN") {
			throw new InputIdentifierAssignmentException(node);
		}
		const leftType = this.typeAnalyser.visit(node.left);
		const rightType = this.typeAnalyser.visit(node.right);
		// Check that the type of the right operand is compatible with the type of the variable being assigned to
		if (leftType !== rightType) {
			throw new IncompatibleOperandsTypesException(
				":=",
				leftType as ExpectedNodeResultType,
				rightType as ExpectedNodeResultType,
				node,
			);
		}
		this.visit(node.left);
		this.visit(node.right);

		if (leftType === "number") {
			const target: NumericType = this.numericTypeAnalyser.visit(
				node.left,
			).type;
			const value = this.numericTypeAnalyser.visit(node.right);
			if (!isImplicitlyAssignable(value, target)) {
				if (value.value !== undefined && isConstantOutOfRange(value, target))
					throw new ConstantOutOfRangeException(
						value.value,
						target,
						node.right,
					);
				throw new ExplicitConversionRequiredException(value.type, target, node);
			}
		}
	}

	protected visitIfControlNode(node: IfControlNode): void {
		const conditionType = this.typeAnalyser.visit(node.condition);
		// Check that the condition of the if control is boolean
		if (conditionType !== "boolean") {
			throw new InvalidControlConditionTypeException(node);
		}
		this.visit(node.condition);
		node.trueBranch.forEach((stmt) => this.visit(stmt));
		if (node.falseBranch) {
			node.falseBranch.forEach((stmt) => this.visit(stmt));
		}
	}

	protected visitTimerBlockNode(node: TimerNode): void {
		const inputType = this.typeAnalyser.visit(node.input);
		if (inputType !== "boolean") {
			throw new InvalidTimerInputTypeException(
				inputType as ExpectedNodeResultType,
				node,
			);
		}
		if (node.lastInput.type !== "IDENTIFIER") {
			throw new InvalidTimerLastInputNodeException(node);
		}
		const lastInputType = this.typeAnalyser.visit(node.lastInput);
		if (lastInputType !== "boolean") {
			throw new InvalidTimerLastInputTypeException(
				lastInputType as ExpectedNodeResultType,
				node,
			);
		}
		if (node.output.type !== "IDENTIFIER") {
			throw new InvalidTimerOutputNodeException(node);
		}
		const outputType = this.typeAnalyser.visit(node.output);
		if (outputType !== "boolean") {
			throw new InvalidTimerOutputTypeException(
				outputType as ExpectedNodeResultType,
				node,
			);
		}
		const presetTimeType = this.typeAnalyser.visit(node.presetTime);
		if (presetTimeType !== "number") {
			throw new InvalidTimerPresetTimeTypeException(
				presetTimeType as ExpectedNodeResultType,
				node,
			);
		}
		if (node.elapsedTime.type !== "IDENTIFIER") {
			throw new InvalidTimerElapsedTimeNodeException(node);
		}
		const elapsedTimeType = this.typeAnalyser.visit(node.elapsedTime);
		if (elapsedTimeType !== "number") {
			throw new InvalidTimerElapsedTimeTypeException(
				elapsedTimeType as ExpectedNodeResultType,
				node,
			);
		}
		this.checkNotBitString("PT", node.presetTime, node);
		this.checkNotBitString("ET", node.elapsedTime, node);
		[
			node.input,
			node.lastInput,
			node.presetTime,
			node.elapsedTime,
			node.output,
		].forEach((operand) => this.visit(operand));
	}

	/** Timer and counter values are signed quantities (TIME and INT in IEC 61131-3): the
	 * Arduino VM compares them as signed 32-bit integers, which a DWORD above 2^31 breaks. */
	private checkNotBitString(
		operand: BlockNumericOperand,
		operandNode: ASTNode,
		blockNode: TimerNode | CounterNode,
	): void {
		const type = this.numericTypeAnalyser.visit(operandNode).type;
		if (isBitStringType(type)) {
			throw new BitStringBlockOperandException(
				operand,
				type,
				blockNode,
				operandNode,
			);
		}
	}

	protected visitTimerStringDeclarationNode(
		node: TimerStringDeclarationNode,
	): void {
		//Timers are evaluated before edges at each cycle, and an edge only lasts one cycle
		const [edge] = new FinderVisitor("EDGE_EXPRESSION").visit(node.input);
		if (edge) throw new EdgeInTimerInputException(node, edge);
		const inputType = this.typeAnalyser.visit(node.input);
		if (inputType !== "boolean") {
			throw new InvalidTimerInputTypeException(
				inputType as ExpectedNodeResultType,
				node,
			);
		}
		this.visit(node.input);
	}

	protected visitCounterBlockNode(node: CounterNode): void {
		const inputType = this.typeAnalyser.visit(node.input);
		if (inputType !== "boolean") {
			throw new InvalidCounterInputTypeException(
				inputType as ExpectedNodeResultType,
				node,
			);
		}
		if (node.lastInput.type !== "IDENTIFIER") {
			throw new InvalidCounterLastInputNodeException(node);
		}
		const lastInputType = this.typeAnalyser.visit(node.lastInput);
		if (lastInputType !== "boolean") {
			throw new InvalidCounterLastInputTypeException(
				lastInputType as ExpectedNodeResultType,
				node,
			);
		}
		const controlType = this.typeAnalyser.visit(node.control);
		if (controlType !== "boolean") {
			throw new InvalidCounterControlTypeException(
				controlType as ExpectedNodeResultType,
				node,
			);
		}
		if (node.currentValue.type !== "IDENTIFIER") {
			throw new InvalidCounterCurrentValueNodeException(node);
		}
		const currentValueType = this.typeAnalyser.visit(node.currentValue);
		if (currentValueType !== "number") {
			throw new InvalidCounterCurrentValueTypeException(
				currentValueType as ExpectedNodeResultType,
				node,
			);
		}
		if (node.output.type !== "IDENTIFIER") {
			throw new InvalidCounterOutputNodeException(node);
		}
		const outputType = this.typeAnalyser.visit(node.output);
		if (outputType !== "boolean") {
			throw new InvalidCounterOutputTypeException(
				outputType as ExpectedNodeResultType,
				node,
			);
		}
		const presetValueType = this.typeAnalyser.visit(node.presetValue);
		if (presetValueType !== "number") {
			throw new InvalidCounterPresetValueTypeException(
				presetValueType as ExpectedNodeResultType,
				node,
			);
		}
		this.checkNotBitString("PV", node.presetValue, node);
		this.checkNotBitString("CV", node.currentValue, node);
		[
			node.input,
			node.lastInput,
			node.control,
			node.presetValue,
			node.currentValue,
			node.output,
		].forEach((operand) => this.visit(operand));
		if (node.down) this.analyseCounterDownPart(node, node.down);
	}

	private analyseCounterDownPart(
		node: CounterNode,
		down: CounterDownPart,
	): void {
		const inputType = this.typeAnalyser.visit(down.input);
		if (inputType !== "boolean") {
			throw new InvalidCounterInputTypeException(
				inputType as ExpectedNodeResultType,
				node,
			);
		}
		if (down.lastInput.type !== "IDENTIFIER") {
			throw new InvalidCounterLastInputNodeException(node);
		}
		const lastInputType = this.typeAnalyser.visit(down.lastInput);
		if (lastInputType !== "boolean") {
			throw new InvalidCounterLastInputTypeException(
				lastInputType as ExpectedNodeResultType,
				node,
			);
		}
		const loadType = this.typeAnalyser.visit(down.load);
		if (loadType !== "boolean") {
			throw new InvalidCounterControlTypeException(
				loadType as ExpectedNodeResultType,
				node,
			);
		}
		if (down.output.type !== "IDENTIFIER") {
			throw new InvalidCounterOutputNodeException(node);
		}
		const outputType = this.typeAnalyser.visit(down.output);
		if (outputType !== "boolean") {
			throw new InvalidCounterOutputTypeException(
				outputType as ExpectedNodeResultType,
				node,
			);
		}
		[down.input, down.lastInput, down.load, down.output].forEach((operand) =>
			this.visit(operand),
		);
	}
}
