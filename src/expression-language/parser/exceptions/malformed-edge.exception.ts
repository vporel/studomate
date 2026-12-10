import ParserException from "./parser.exception";

/** An edge symbol (`↑`, `↓`) that no operand follows. */
export default class MalformedEdgeException extends ParserException {
	private readonly symbol: string;

	constructor(symbol: string, position: number) {
		super(
			`Missing operand after "${symbol}" at position ${position}`,
			position,
		);
		this.symbol = symbol;
	}

	getSymbol(): string {
		return this.symbol;
	}
}
