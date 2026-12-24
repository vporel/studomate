import ConnectionBuilder from "@/schemas/grafcet/builders/connection.builder";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import StepBuilder from "@/schemas/grafcet/builders/step.builder";
import TransitionBuilder from "@/schemas/grafcet/builders/transition.builder";
import type { NodeChange } from "@xyflow/react";
import getMovedConnections from "./grafcet-moved-connections";

function buildGrafcet(points: [number, number][]) {
	const link = new ConnectionBuilder()
		.id("link")
		.source("step", "s", "source:successor")
		.target("transition", "t", "target:predecessor")
		.build();
	link.data = { points };
	const grafcet = new GrafcetBuilder()
		.addStep(new StepBuilder().id("s").number(1).position(0, 0).build())
		.addTransition(new TransitionBuilder().id("t").position(0, 100).build())
		.build();
	grafcet.connections.push(link);
	return grafcet;
}

const move = (id: string, x: number, y: number): NodeChange => ({
	type: "position",
	id,
	position: { x, y },
	dragging: true,
});

describe("getMovedConnections", () => {
	it("translates the bends when both ends move by the same offset", () => {
		const grafcet = buildGrafcet([[10, 20]]);

		const [moved] = getMovedConnections(
			[move("s", 30, 40), move("t", 30, 140)],
			grafcet,
		);

		expect(moved.data!.points).toEqual([[40, 60]]);
		expect(grafcet.connections[0].data!.points).toEqual([[10, 20]]);
	});

	it("returns the saved bends when the block is back to its origin", () => {
		const [moved] = getMovedConnections(
			[move("s", 0, 0), move("t", 0, 100)],
			buildGrafcet([[10, 20]]),
		);

		expect(moved.data!.points).toEqual([[10, 20]]);
	});

	it("ignores a connection with a single moved end", () => {
		expect(
			getMovedConnections([move("s", 30, 40)], buildGrafcet([[10, 20]])),
		).toEqual([]);
	});

	it("ignores ends moved by different offsets", () => {
		expect(
			getMovedConnections(
				[move("s", 30, 0), move("t", 0, 100)],
				buildGrafcet([[10, 20]]),
			),
		).toEqual([]);
	});

	it("ignores a connection without bends", () => {
		expect(
			getMovedConnections(
				[move("s", 30, 40), move("t", 30, 140)],
				buildGrafcet([]),
			),
		).toEqual([]);
	});
});
