import { createRandomId } from "@/ids";
import Grafcet from "../grafcet.schema";
import {
	STEP_HANDLE_SOURCE_SUCCESSOR,
	STEP_HANDLE_TARGET_PREDECESSOR,
} from "../step.schema";
import {
	TRANSITION_HANDLE_SOURCE_SUCCESSOR,
	TRANSITION_HANDLE_TARGET_PREDECESSOR,
} from "../transition.schema";
import ConnectionBuilder from "./connection.builder";
import GrafcetBuilder from "./grafcet.builder";
import StepBuilder from "./step.builder";
import TransitionBuilder from "./transition.builder";

const ENTRY_POSITION = { x: 200, y: 100 };
const TRANSITION_Y = 150;
const EXIT_Y = 190;

/** A new macro expansion: its entry step linked to its exit step through an empty transition. */
export default function buildMacroExpansion(
	name: string,
	macroNumber: number,
): Grafcet {
	const { x, y } = ENTRY_POSITION;
	const entry = new StepBuilder()
		.id(createRandomId())
		.macroRole("entry")
		.position(x, y)
		.build();
	const transition = new TransitionBuilder()
		.id(createRandomId())
		.position(x, TRANSITION_Y)
		.build();
	const exit = new StepBuilder()
		.id(createRandomId())
		.macroRole("exit")
		.position(x, EXIT_Y)
		.build();
	return new GrafcetBuilder()
		.id(createRandomId())
		.name(name)
		.macroExpansion(macroNumber)
		.addSteps(entry, exit)
		.addTransition(transition)
		.addConnections(
			new ConnectionBuilder()
				.id(createRandomId())
				.source("step", entry.id, STEP_HANDLE_SOURCE_SUCCESSOR)
				.target(
					"transition",
					transition.id,
					TRANSITION_HANDLE_TARGET_PREDECESSOR,
				)
				.build(),
			new ConnectionBuilder()
				.id(createRandomId())
				.source("transition", transition.id, TRANSITION_HANDLE_SOURCE_SUCCESSOR)
				.target("step", exit.id, STEP_HANDLE_TARGET_PREDECESSOR)
				.build(),
		)
		.build();
}
