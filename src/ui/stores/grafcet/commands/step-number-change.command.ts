import type { Dialect } from "@/expression-language/dialect.enum";
import AbstractGrafcetCommand from "@/schemas/grafcet/commands/abstract-grafcet.command";
import type Grafcet from "@/schemas/grafcet/grafcet.schema";
import StepNumberChangeHelper, {
	type StepNumberChange,
} from "@/schemas/grafcet/helpers/step-number-change.helper";

type StepNumberChangePayload = {
	changes: StepNumberChange[];
	dialect: Dialect;
	/** Rewrites the other programs of the project, the grafcet being edited excepted. */
	write: (changes: StepNumberChange[], originGrafcetId: string) => void;
};

/**
 * Makes the references to renumbered steps or macros follow, in the grafcet being edited and in
 * the rest of the project. Undoing applies the inverse renumbering.
 */
export default class StepNumberChangeCommand extends AbstractGrafcetCommand<StepNumberChangePayload> {
	getType(): string {
		return "step-number-change";
	}

	execute(grafcet: Grafcet): [Grafcet, boolean] {
		const { changes } = this.payload;
		if (changes.length === 0) return [grafcet, false];
		this.apply(grafcet, changes);
		return [grafcet, true];
	}

	cancel(grafcet: Grafcet): Grafcet {
		this.apply(grafcet, StepNumberChangeHelper.invert(this.payload.changes));
		return grafcet;
	}

	private apply(grafcet: Grafcet, changes: StepNumberChange[]): void {
		grafcet.followStepNumberChanges(changes, this.payload.dialect);
		this.payload.write(changes, grafcet.id);
	}
}
