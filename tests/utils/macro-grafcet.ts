import ConnectionBuilder from "@/schemas/grafcet/builders/connection.builder";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import JunctionAndEndBuilder from "@/schemas/grafcet/builders/junction-and-end.builder";
import JunctionAndStartBuilder from "@/schemas/grafcet/builders/junction-and-start.builder";
import JunctionOrEndBuilder from "@/schemas/grafcet/builders/junction-or-end.builder";
import JunctionOrStartBuilder from "@/schemas/grafcet/builders/junction-or-start.builder";
import MacroStepBuilder from "@/schemas/grafcet/builders/macro-step.builder";
import StepBuilder from "@/schemas/grafcet/builders/step.builder";
import TransitionBuilder from "@/schemas/grafcet/builders/transition.builder";
import { ElementType } from "@/schemas/grafcet/element.schema";
import Grafcet from "@/schemas/grafcet/grafcet.schema";

/**
 * A node of the diagram: a step number (`"50"`), `"E"` or `"S"` for the entry and exit steps of
 * an expansion, or the id of a macro-step.
 */
type NodeKey = string;

/** `[from, receptivity, to]`. Several nodes on a side draw an AND junction. */
export type MacroTransition = [
	NodeKey | NodeKey[],
	string,
	NodeKey | NodeKey[],
];

export type MacroGrafcetSpec = {
	id: string;
	/** Present for a macro expansion, which gets its entry and exit steps. */
	macroNumber?: number;
	initials?: number[];
	/** Macro-step id → id of its expansion. */
	macros?: Record<string, string>;
	transitions: MacroTransition[];
};

type End = { type: ElementType; id: string; handle: string };

/**
 * Builds a grafcet from its transitions. A node with several outgoing transitions gets an OR
 * divergence (branches in declaration order), one with several incoming ones an OR convergence.
 */
export default function buildMacroGrafcet({
	id,
	macroNumber,
	initials = [],
	macros = {},
	transitions,
}: MacroGrafcetSpec): Grafcet {
	const builder = new GrafcetBuilder().id(id).name(id);
	if (macroNumber !== undefined) builder.macroExpansion(macroNumber);

	const keys = new Set<NodeKey>(initials.map(String));
	if (macroNumber !== undefined) ["E", "S"].forEach((k) => keys.add(k));
	Object.keys(macros).forEach((k) => keys.add(k));
	transitions.forEach(([from, , to]) =>
		[from, to].flat().forEach((k) => keys.add(k)),
	);

	const elementId = (key: NodeKey) => `${id}-${key}`;
	const nodeType = (key: NodeKey): ElementType =>
		key in macros ? "macro-step" : "step";
	for (const key of keys) {
		if (key in macros) {
			builder.addMacroSteps(
				new MacroStepBuilder()
					.id(elementId(key))
					.expansionId(macros[key])
					.build(),
			);
			continue;
		}
		const step = new StepBuilder().id(elementId(key));
		if (key === "E") step.macroRole("entry");
		else if (key === "S") step.macroRole("exit");
		else step.number(Number(key)).initial(initials.includes(Number(key)));
		builder.addStep(step.build());
	}

	let linkCount = 0;
	const link = (source: End, target: End) =>
		builder.addConnection(
			new ConnectionBuilder()
				.id(`${id}-c${linkCount++}`)
				.source(source.type, source.id, source.handle)
				.target(target.type, target.id, target.handle)
				.build(),
		);
	const nodeOutput = (key: NodeKey): End => ({
		type: nodeType(key),
		id: elementId(key),
		handle: "source:successor",
	});
	const nodeInput = (key: NodeKey): End => ({
		type: nodeType(key),
		id: elementId(key),
		handle: "target:predecessor",
	});

	const transitionEnd = (i: number, handle: string): End => ({
		type: "transition",
		id: `${id}-t${i}`,
		handle,
	});
	transitions.forEach(([, receptivity], i) =>
		builder.addTransition(
			new TransitionBuilder().id(`${id}-t${i}`).expression(receptivity).build(),
		),
	);

	const indexesOf = (side: 0 | 2, key: NodeKey) =>
		transitions.flatMap((t, i) => (t[side] === key ? [i] : []));

	for (const key of keys) {
		const downstream = indexesOf(0, key);
		if (downstream.length === 1) {
			link(nodeOutput(key), transitionEnd(downstream[0], "target:predecessor"));
		} else if (downstream.length > 1) {
			const junction = new JunctionOrStartBuilder()
				.id(`${id}-os-${key}`)
				.nBranches(downstream.length)
				.build();
			builder.addJunctionOrStart(junction);
			const pivot = {
				type: "junction-or-start" as const,
				id: junction.id,
				handle: "pivot",
			};
			link(nodeOutput(key), pivot);
			downstream.forEach((t, branch) =>
				link(
					{ ...pivot, handle: junction.data.branchesOrder[branch] },
					transitionEnd(t, "target:predecessor"),
				),
			);
		}

		const upstream = indexesOf(2, key);
		if (upstream.length === 1) {
			link(transitionEnd(upstream[0], "source:successor"), nodeInput(key));
		} else if (upstream.length > 1) {
			const junction = new JunctionOrEndBuilder()
				.id(`${id}-oe-${key}`)
				.nBranches(upstream.length)
				.build();
			builder.addJunctionOrEnd(junction);
			const pivot = {
				type: "junction-or-end" as const,
				id: junction.id,
				handle: "pivot",
			};
			upstream.forEach((t, branch) =>
				link(transitionEnd(t, "source:successor"), {
					...pivot,
					handle: junction.data.branchesOrder[branch],
				}),
			);
			link(pivot, nodeInput(key));
		}
	}

	transitions.forEach(([from, , to], i) => {
		if (Array.isArray(from)) {
			const junction = new JunctionAndEndBuilder()
				.id(`${id}-ae-${i}`)
				.nBranches(from.length)
				.build();
			builder.addJunctionAndEnd(junction);
			const pivot = {
				type: "junction-and-end" as const,
				id: junction.id,
				handle: "pivot",
			};
			from.forEach((key, branch) =>
				link(nodeOutput(key), {
					...pivot,
					handle: junction.data.branchesOrder[branch],
				}),
			);
			link(pivot, transitionEnd(i, "target:predecessor"));
		}
		if (Array.isArray(to)) {
			const junction = new JunctionAndStartBuilder()
				.id(`${id}-as-${i}`)
				.nBranches(to.length)
				.build();
			builder.addJunctionAndStart(junction);
			const pivot = {
				type: "junction-and-start" as const,
				id: junction.id,
				handle: "pivot",
			};
			link(transitionEnd(i, "source:successor"), pivot);
			to.forEach((key, branch) =>
				link(
					{ ...pivot, handle: junction.data.branchesOrder[branch] },
					nodeInput(key),
				),
			);
		}
	});

	return builder.build();
}
