import AbstractGrafcetCommand from "@/schemas/grafcet/commands/abstract-grafcet.command";
import type Grafcet from "@/schemas/grafcet/grafcet.schema";

type MacroNumberSetPayload = {
	expansionId: string;
	previousNumber: number | "";
	number: number | "";
	/** Writes the number on the expansion, which is another program of the project. */
	write: (expansionId: string, number: number | "") => void;
};

/**
 * Renumbers the macro of a macro-step. It belongs to the history of the grafcet holding the
 * macro-step, which it leaves untouched: the number is carried by the expansion.
 */
export default class MacroNumberSetCommand extends AbstractGrafcetCommand<MacroNumberSetPayload> {
	getType(): string {
		return "macro-number-set";
	}

	execute(grafcet: Grafcet): [Grafcet, boolean] {
		const { expansionId, previousNumber, number, write } = this.payload;
		if (previousNumber === number) return [grafcet, false];
		write(expansionId, number);
		return [grafcet, true];
	}

	cancel(grafcet: Grafcet): Grafcet {
		const { expansionId, previousNumber, write } = this.payload;
		write(expansionId, previousNumber);
		return grafcet;
	}
}
