import ConnectionBuilder from "../builders/connection.builder";
import GrafcetBuilder from "../builders/grafcet.builder";
import StepBuilder from "../builders/step.builder";
import Grafcet, { GRAFCET_DEFAULT_PAGE_SIZE } from "../grafcet.schema";
import PageResizeCommand from "./page-resize.command";

function buildGrafcet() {
	const grafcet = new GrafcetBuilder()
		.addStep(new StepBuilder().id("s1").position(100, 100).build())
		.addStep(new StepBuilder().id("s2").position(100, 300).build())
		.build();
	const connection = new ConnectionBuilder()
		.id("c1")
		.source("step", "s1", "source:successor")
		.target("step", "s2", "target:predecessor")
		.build();
	connection.data = { points: [[50, 200]] };
	grafcet.connections = [connection];
	return grafcet;
}

const grow = () =>
	new PageResizeCommand({
		size: { width: 894, height: 1173 },
		previousSize: { ...GRAFCET_DEFAULT_PAGE_SIZE },
		offset: { x: 100, y: 50 },
	});

describe("PageResizeCommand", () => {
	it("change la taille et déplace les éléments et les coudes", () => {
		const [grafcet, valid] = grow().execute(buildGrafcet());

		expect(valid).toBe(true);
		expect(grafcet.getPageSize()).toEqual({ width: 894, height: 1173 });
		expect(grafcet.steps.s1.position).toEqual({ x: 200, y: 150 });
		expect(grafcet.connections[0].data.points).toEqual([[150, 250]]);
	});

	it("s'annule", () => {
		const command = grow();
		const [resized] = command.execute(buildGrafcet());

		const grafcet = command.cancel(resized);

		expect(grafcet.getPageSize()).toEqual(GRAFCET_DEFAULT_PAGE_SIZE);
		expect(grafcet.steps.s1.position).toEqual({ x: 100, y: 100 });
		expect(grafcet.connections[0].data.points).toEqual([[50, 200]]);
	});

	it("leaves a link without bends unchanged through execution and undo", () => {
		const source = buildGrafcet();
		source.connections[0].data = undefined as never;
		const before = JSON.stringify(source.connections);
		const command = grow();

		const grafcet = command.cancel(command.execute(source)[0]);

		expect(JSON.stringify(grafcet.connections)).toBe(before);
	});

	it("est ignorée quand rien ne change", () => {
		const command = new PageResizeCommand({
			size: { ...GRAFCET_DEFAULT_PAGE_SIZE },
			previousSize: { ...GRAFCET_DEFAULT_PAGE_SIZE },
			offset: { x: 0, y: 0 },
		});

		expect(command.execute(buildGrafcet())[1]).toBe(false);
	});

	it("conserve la taille de page à la copie et à la relecture JSON", () => {
		const [grafcet] = grow().execute(buildGrafcet());

		expect(grafcet.copy().getPageSize()).toEqual(grafcet.getPageSize());
		expect(
			Grafcet.createFromJSON(JSON.stringify(grafcet)).getPageSize(),
		).toEqual(grafcet.getPageSize());
	});
});
