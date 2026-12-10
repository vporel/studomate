import { Dialect } from "@/expression-language/dialect.enum";
import { Lexer } from "@/expression-language/lexer/lexer";
import Parser from "@/expression-language/parser/parser";
import { DivisionByZeroException } from "@/expression-language/interpreter/exceptions/division-by-zero.exception";
import BlocksBuilder from "@/expression-language/ast/builders/blocks.builder";
import ControlsBuilder from "@/expression-language/ast/builders/controls.builder";
import ExpressionsBuilder from "@/expression-language/ast/builders/expressions.builder";
import IdentifiersBuilder from "@/expression-language/ast/builders/identifiers.builder";
import LiteralsBuilder from "@/expression-language/ast/builders/literals.builder";
import StatementsBuilder from "@/expression-language/ast/builders/statements.builder";
import SimplifierVisitor from "./simplifier.visitor";
import { parseExpressionCached } from "@/expression-language/parse-expression-cached";

/** `5 + 3`, comme AST — pour tester le repliement de constante dans un nœud composite sans
 * dépendre du texte source (ces nœuds ne s'écrivent jamais directement en expression). */
function foldableAddition() {
	return ExpressionsBuilder.buildArithmeticExpressionNode(
		"+",
		LiteralsBuilder.buildNumberNode(5),
		LiteralsBuilder.buildNumberNode(3),
	);
}

describe("SimplifierVisitor", () => {
	let simplifier: SimplifierVisitor;
	let lexer: Lexer;

	beforeEach(() => {
		simplifier = new SimplifierVisitor();
		lexer = new Lexer(Dialect.FR);
	});

	const parseAndSimplify = (expression: string) => {
		const tokens = lexer.tokenize(expression);
		const parser = new Parser(tokens);
		const ast = parser.parse();
		return simplifier.visit(ast);
	};

	describe("literals", () => {
		it("keeps literals unchanged", () => {
			const result = parseAndSimplify("42");
			expect(result.type).toBe("NUMBER_LITERAL");
			expect((result as any).value).toBe(42);
		});

		it("keeps boolean literals unchanged", () => {
			const result = parseAndSimplify("VRAI");
			expect(result.type).toBe("BOOLEAN_LITERAL");
			expect((result as any).value).toBe(true);
		});
	});

	describe("identifiers", () => {
		it("keeps identifiers unchanged", () => {
			const result = parseAndSimplify("x");
			expect(result.type).toBe("IDENTIFIER");
			expect((result as any).value).toBe("x");
		});
	});

	describe("arithmetic simplification", () => {
		it("simplifies constant addition", () => {
			const result = parseAndSimplify("5 + 3");
			expect(result.type).toBe("NUMBER_LITERAL");
			expect((result as any).value).toBe(8);
		});

		it("simplifies constant subtraction", () => {
			const result = parseAndSimplify("10 - 4");
			expect(result.type).toBe("NUMBER_LITERAL");
			expect((result as any).value).toBe(6);
		});

		it("simplifies constant multiplication", () => {
			const result = parseAndSimplify("6 * 7");
			expect(result.type).toBe("NUMBER_LITERAL");
			expect((result as any).value).toBe(42);
		});

		it("simplifies constant division", () => {
			const result = parseAndSimplify("20 / 4");
			expect(result.type).toBe("NUMBER_LITERAL");
			expect((result as any).value).toBe(5);
		});

		it("throws on division by zero", () => {
			expect(() => parseAndSimplify("10 / 0")).toThrow(DivisionByZeroException);
		});

		it("keeps expressions with variables", () => {
			const result = parseAndSimplify("x + 5");
			expect(result.type).toBe("ARITHMETIC_EXPRESSION");
		});
	});

	describe("logical simplification", () => {
		it("simplifies constant AND", () => {
			const result = parseAndSimplify("VRAI ET FAUX");
			expect(result.type).toBe("BOOLEAN_LITERAL");
			expect((result as any).value).toBe(false);
		});

		it("simplifies constant OR", () => {
			const result = parseAndSimplify("VRAI OU FAUX");
			expect(result.type).toBe("BOOLEAN_LITERAL");
			expect((result as any).value).toBe(true);
		});

		it("simplifies true AND x to x", () => {
			const result = parseAndSimplify("VRAI ET x");
			expect(result.type).toBe("IDENTIFIER");
			expect((result as any).value).toBe("x");
		});

		it("simplifies false AND x to false", () => {
			const result = parseAndSimplify("FAUX ET x");
			expect(result.type).toBe("BOOLEAN_LITERAL");
			expect((result as any).value).toBe(false);
		});

		it("simplifies x AND true to x", () => {
			const result = parseAndSimplify("x ET VRAI");
			expect(result.type).toBe("IDENTIFIER");
			expect((result as any).value).toBe("x");
		});

		it("simplifies x AND false to false", () => {
			const result = parseAndSimplify("x ET FAUX");
			expect(result.type).toBe("BOOLEAN_LITERAL");
			expect((result as any).value).toBe(false);
		});

		it("simplifies true OR x to true", () => {
			const result = parseAndSimplify("VRAI OU x");
			expect(result.type).toBe("BOOLEAN_LITERAL");
			expect((result as any).value).toBe(true);
		});

		it("simplifies false OR x to x", () => {
			const result = parseAndSimplify("FAUX OU x");
			expect(result.type).toBe("IDENTIFIER");
			expect((result as any).value).toBe("x");
		});

		it("simplifies x OR true to true", () => {
			const result = parseAndSimplify("x OU VRAI");
			expect(result.type).toBe("BOOLEAN_LITERAL");
			expect((result as any).value).toBe(true);
		});

		it("simplifies x OR false to x", () => {
			const result = parseAndSimplify("x OU FAUX");
			expect(result.type).toBe("IDENTIFIER");
			expect((result as any).value).toBe("x");
		});
	});

	describe("unary operations", () => {
		it("simplifies NOT with boolean literal", () => {
			const result = parseAndSimplify("NON VRAI");
			expect(result.type).toBe("BOOLEAN_LITERAL");
			expect((result as any).value).toBe(false);
		});

		it("keeps NOT with non-literal", () => {
			const result = parseAndSimplify("NON x");
			expect(result.type).toBe("UNARY_EXPRESSION");
		});

		it("simplifies unary minus with number literal", () => {
			const result = parseAndSimplify("-5");
			expect(result.type).toBe("NUMBER_LITERAL");
			expect((result as any).value).toBe(-5);
		});

		it("keeps unary minus with non-literal", () => {
			const result = parseAndSimplify("-x");
			expect(result.type).toBe("UNARY_EXPRESSION");
			expect((result as any).operator).toBe("-");
		});
	});

	describe("complex expressions", () => {
		it("simplifies nested constant expressions", () => {
			const result = parseAndSimplify("(5 + 3) * 2");
			expect(result.type).toBe("NUMBER_LITERAL");
			expect((result as any).value).toBe(16);
		});

		it("partially simplifies mixed expressions", () => {
			const result = parseAndSimplify("x + (5 + 3)");
			expect(result.type).toBe("ARITHMETIC_EXPRESSION");
			// Right side should be simplified to 8
			expect((result as any).right.type).toBe("NUMBER_LITERAL");
			expect((result as any).right.value).toBe(8);
		});

		it("simplifies logical chains with constants", () => {
			const result = parseAndSimplify("x ET VRAI");
			expect(result.type).toBe("IDENTIFIER");
			expect((result as any).value).toBe("x");
		});
	});

	describe("comparison expressions", () => {
		it("keeps comparison expressions unchanged when sides aren't foldable", () => {
			const result = parseAndSimplify("x > 5");
			expect(result.type).toBe("COMPARISON_EXPRESSION");
		});

		it("simplifies a constant sub-expression on either side", () => {
			const result = parseAndSimplify("x > (5 + 3)");
			expect(result.type).toBe("COMPARISON_EXPRESSION");
			expect((result as any).right.type).toBe("NUMBER_LITERAL");
			expect((result as any).right.value).toBe(8);
		});

		it("throws when a side folds down to a division by zero", () => {
			expect(() => parseAndSimplify("(10 / 0) > x")).toThrow(
				DivisionByZeroException,
			);
		});
	});

	describe("assignment statements", () => {
		it("keeps assignment statements unchanged when the right side isn't foldable", () => {
			const result = parseAndSimplify("x := 42");
			expect(result.type).toBe("ASSIGN_STATEMENT");
		});

		it("simplifies a constant right-hand side", () => {
			const result = parseAndSimplify("x := 5 + 3");
			expect(result.type).toBe("ASSIGN_STATEMENT");
			expect((result as any).right.type).toBe("NUMBER_LITERAL");
			expect((result as any).right.value).toBe(8);
		});

		it("throws when the right side folds down to a division by zero", () => {
			expect(() => parseAndSimplify("x := 10 / 0")).toThrow(
				DivisionByZeroException,
			);
		});
	});

	describe("if control nodes", () => {
		it("simplifies a constant condition and a constant statement in each branch", () => {
			const node = ControlsBuilder.buildIfControlNode(
				foldableAddition(),
				[
					StatementsBuilder.buildAssignStatementNode(
						IdentifiersBuilder.buildIdentifierNode("x"),
						foldableAddition(),
					),
				],
				[
					StatementsBuilder.buildAssignStatementNode(
						IdentifiersBuilder.buildIdentifierNode("y"),
						foldableAddition(),
					),
				],
			);

			const result = simplifier.visit(node) as any;

			expect(result.condition.type).toBe("NUMBER_LITERAL");
			expect(result.condition.value).toBe(8);
			expect(result.trueBranch[0].right.value).toBe(8);
			expect(result.falseBranch[0].right.value).toBe(8);
		});

		it("throws when a branch statement folds down to a division by zero", () => {
			const node = ControlsBuilder.buildIfControlNode(
				LiteralsBuilder.buildBooleanNode(true),
				[
					StatementsBuilder.buildAssignStatementNode(
						IdentifiersBuilder.buildIdentifierNode("x"),
						ExpressionsBuilder.buildArithmeticExpressionNode(
							"/",
							LiteralsBuilder.buildNumberNode(10),
							LiteralsBuilder.buildNumberNode(0),
						),
					),
				],
				null,
			);

			expect(() => simplifier.visit(node)).toThrow(DivisionByZeroException);
		});
	});

	describe("timer block nodes", () => {
		it("simplifies a constant presetTime", () => {
			const node = BlocksBuilder.buildTimerNode(
				"TON",
				IdentifiersBuilder.buildIdentifierNode("in"),
				IdentifiersBuilder.buildIdentifierNode("lastIn"),
				foldableAddition(),
				IdentifiersBuilder.buildIdentifierNode("et"),
				IdentifiersBuilder.buildIdentifierNode("q"),
			);

			const result = simplifier.visit(node) as any;

			expect(result.presetTime.type).toBe("NUMBER_LITERAL");
			expect(result.presetTime.value).toBe(8);
		});
	});

	describe("counter block nodes", () => {
		it("simplifies a constant presetValue", () => {
			const node = BlocksBuilder.buildCounterNode(
				"CTU",
				IdentifiersBuilder.buildIdentifierNode("in"),
				IdentifiersBuilder.buildIdentifierNode("lastIn"),
				IdentifiersBuilder.buildIdentifierNode("ctrl"),
				foldableAddition(),
				IdentifiersBuilder.buildIdentifierNode("cv"),
				IdentifiersBuilder.buildIdentifierNode("q"),
			);

			const result = simplifier.visit(node) as any;

			expect(result.presetValue.type).toBe("NUMBER_LITERAL");
			expect(result.presetValue.value).toBe(8);
		});

		it("simplifies and preserves the CTUD down part", () => {
			const down = {
				input: IdentifiersBuilder.buildIdentifierNode("cd"),
				lastInput: IdentifiersBuilder.buildIdentifierNode("lastCd"),
				load: IdentifiersBuilder.buildIdentifierNode("ld"),
				output: IdentifiersBuilder.buildIdentifierNode("qd"),
			};
			const node = BlocksBuilder.buildCounterNode(
				"CTUD",
				IdentifiersBuilder.buildIdentifierNode("in"),
				IdentifiersBuilder.buildIdentifierNode("lastIn"),
				IdentifiersBuilder.buildIdentifierNode("ctrl"),
				foldableAddition(),
				IdentifiersBuilder.buildIdentifierNode("cv"),
				IdentifiersBuilder.buildIdentifierNode("q"),
				down,
			);

			const result = simplifier.visit(node) as any;

			expect(result.down).toMatchObject({
				input: { value: "cd" },
				lastInput: { value: "lastCd" },
				load: { value: "ld" },
				output: { value: "qd" },
			});
		});
	});

	describe("repli des constantes selon leur type", () => {
		const simplify = (input: string) =>
			simplifier.visit(new Parser(lexer.tokenize(input)).parse());

		it("tronque la division de deux constantes entières", () => {
			expect(simplify("7 / 2")).toMatchObject({
				type: "NUMBER_LITERAL",
				value: 3,
				kind: "integer",
			});
		});

		it("garde un quotient réel dès qu'une constante est réelle", () => {
			expect(simplify("7.0 / 2")).toMatchObject({
				type: "NUMBER_LITERAL",
				value: 3.5,
				kind: "real",
			});
		});

		it("conserve le genre réel d'une constante négative", () => {
			expect(simplify("-2.0")).toMatchObject({ value: -2, kind: "real" });
		});

		it("ne replie pas une opération sur une constante TIME", () => {
			expect(simplify("T#1s + T#2s").type).toBe("ARITHMETIC_EXPRESSION");
		});

		it("simplifie l'argument d'une conversion sans supprimer la conversion", () => {
			expect(simplify("DINT_TO_INT(2 + 3)")).toMatchObject({
				type: "CONVERSION_EXPRESSION",
				sourceType: "DINT",
				targetType: "INT",
				expr: { type: "NUMBER_LITERAL", value: 5 },
			});
		});
	});

	describe("edge expressions", () => {
		const simplify = (input: string) =>
			new SimplifierVisitor().visit(
				parseExpressionCached(input, Dialect.FR).ast,
			);

		it("simplifies the operand", () => {
			expect(simplify("↑(a ET VRAI)")).toMatchObject({
				type: "EDGE_EXPRESSION",
				edge: "rising",
				expr: { type: "IDENTIFIER", value: "a" },
			});
		});

		it("never folds an edge over a constant", () => {
			expect(simplify("↓VRAI")).toMatchObject({
				type: "EDGE_EXPRESSION",
				edge: "falling",
				expr: { type: "BOOLEAN_LITERAL", value: true },
			});
		});

		it("does not cancel two nested edges", () => {
			expect(simplify("↑↑a")).toMatchObject({
				type: "EDGE_EXPRESSION",
				expr: { type: "EDGE_EXPRESSION" },
			});
		});
	});
});
