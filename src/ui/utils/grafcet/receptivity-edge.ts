import { ASTNode } from "@/expression-language/ast/nodes/ast-node";
import FinderVisitor from "@/expression-language/ast/visitors/finder.visitor";
import { Dialect } from "@/expression-language/dialect.enum";
import { EDGE_SYMBOLS, EdgeType } from "@/expression-language/edges";
import { parseExpressionCached } from "@/expression-language/parse-expression-cached";
import { Token, TokenType } from "@/expression-language/tokens/tokens";

export type ReceptivityEdgeInfo = {
	/** Edge applied to the whole receptivity (`↑(a ET b)`, `↓a`). */
	outerEdge: EdgeType | null;
	/** An edge other than the outer one: wrapping the receptivity would nest edges. */
	hasInnerEdge: boolean;
};

/** Why a receptivity can take no edge at all. */
export type ReceptivityEdgeObstacle = "empty" | "unreadable" | "assignment";

export function getReceptivityEdgeInfo(
	expression: string,
	dialect: Dialect,
): ReceptivityEdgeInfo | ReceptivityEdgeObstacle {
	if (expression.trim() === "") return "empty";
	let ast: ASTNode;
	try {
		ast = parseExpressionCached(expression, dialect).ast;
	} catch {
		return "unreadable";
	}
	if (ast.type === "ASSIGN_STATEMENT") return "assignment";
	const outerEdge = ast.type === "EDGE_EXPRESSION" ? ast.edge : null;
	const inner = ast.type === "EDGE_EXPRESSION" ? ast.expr : ast;
	return {
		outerEdge,
		hasInnerEdge: new FinderVisitor("EDGE_EXPRESSION").visit(inner).length > 0,
	};
}

/** Index of the parenthesis closing the one at `openIndex`. */
function closingParenIndex(tokens: Token[], openIndex: number): number {
	let depth = 0;
	for (let i = openIndex; i < tokens.length; i++) {
		if (tokens[i].type === TokenType.LPAREN) depth++;
		else if (tokens[i].type === TokenType.RPAREN && --depth === 0) return i;
	}
	return -1;
}

/** Whether `tokens[openIndex]` opens a pair enclosing everything up to `closeIndex` included. */
function isEnclosingPair(
	tokens: Token[],
	openIndex: number,
	closeIndex: number,
): boolean {
	return (
		tokens[openIndex]?.type === TokenType.LPAREN &&
		closingParenIndex(tokens, openIndex) === closeIndex
	);
}

function removeCharsAt(text: string, positions: number[]): string {
	return [...positions]
		.sort((a, b) => b - a)
		.reduce(
			(result, position) =>
				result.slice(0, position) + result.slice(position + 1),
			text,
		);
}

/**
 * Applies `edge` to the whole receptivity, replacing the outer edge if there is one; `null`
 * removes it. The text is edited in place, so that its line breaks are kept. Returned unchanged
 * when the edge cannot be applied.
 */
export function setReceptivityEdge(
	expression: string,
	edge: EdgeType | null,
	dialect: Dialect,
): string {
	const info = getReceptivityEdgeInfo(expression, dialect);
	if (
		typeof info === "string" ||
		info.outerEdge === edge ||
		(edge && info.hasInnerEdge)
	)
		return expression;

	const { tokens } = parseExpressionCached(expression, dialect);
	const lastIndex = tokens.length - 2; //The last token is EOF

	if (info.outerEdge) {
		//Only parentheses can precede the outer edge: `(↑a)`
		const symbolIndex = tokens.findIndex((t) => t.type !== TokenType.LPAREN);
		const symbolPosition = tokens[symbolIndex].position;
		if (edge) {
			return (
				expression.slice(0, symbolPosition) +
				EDGE_SYMBOLS[edge] +
				expression.slice(symbolPosition + 1)
			);
		}
		const removed = [symbolPosition];
		const closeIndex = lastIndex - symbolIndex;
		if (isEnclosingPair(tokens, symbolIndex + 1, closeIndex)) {
			removed.push(
				tokens[symbolIndex + 1].position,
				tokens[closeIndex].position,
			);
		}
		return removeCharsAt(expression, removed).trim();
	}

	if (!edge) return expression;
	const isAtomic =
		(tokens.length === 2 && tokens[0].type === TokenType.IDENTIFIER) ||
		isEnclosingPair(tokens, 0, lastIndex);
	return isAtomic
		? EDGE_SYMBOLS[edge] + expression.trim()
		: `${EDGE_SYMBOLS[edge]}(${expression})`;
}
