import { Dialect } from "@/expression-language/dialect.enum";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import {
	createCoilElement,
	createContactElement,
	createRailTerminalElement,
} from "@/schemas/ladder/element.schema";
import Project from "@/schemas/project/project.schema";
import { GrafcetFactory } from "@tests/utils/grafcet-factory";
import { wireInSeries } from "@tests/utils/ladder-factory";
import PlcScenario from "@tests/utils/plc-scenario";
import { ProjectFactory } from "@tests/utils/project-factory";
import { compileProject, compileToPLC } from "@tests/utils/test-helpers";
import { VariableFactory } from "@tests/utils/variable-factory";

function inputs(...names: string[]) {
	return names.map((name) => VariableFactory.createLogicInput(name));
}

/** X0 (initial) ─[first]→ X1 ─[second]→ X0. */
function cycle(first: string, second: string = "FAUX", startNumber = 0) {
	return GrafcetFactory.createSimpleCycle(
		`g${startNumber}`,
		first,
		second,
		startNumber,
	);
}

function project(grafcets: Grafcet[], variables = inputs("a", "b", "go")) {
	return ProjectFactory.create(variables, grafcets);
}

describe("Edges in GRAFCET receptivities", () => {
	let scenarios: PlcScenario[] = [];

	beforeEach(() => {
		jest.useFakeTimers();
		VariableFactory.reset();
		ProjectFactory.reset();
	});

	afterEach(() => {
		scenarios.forEach((scenario) => scenario.stop());
		scenarios = [];
		jest.useRealTimers();
	});

	/** A running project, past its first two scans. */
	async function run(
		built: Project,
		initialInputs: Record<string, boolean> = {},
		settleCycles = 2,
	) {
		const scenario = new PlcScenario(built);
		scenarios.push(scenario);
		for (const [name, value] of Object.entries(initialInputs))
			scenario.set(name, value);
		await scenario.cycles(settleCycles);
		return scenario;
	}

	async function change(
		scenario: PlcScenario,
		name: string,
		value: boolean,
		cycles = 1,
	) {
		scenario.set(name, value);
		await scenario.cycles(cycles);
	}

	describe("rising and falling edges", () => {
		it("crosses on the change of the variable, not on its level", async () => {
			const s = await run(project([cycle("↑a", "↓a")]));

			await change(s, "a", true);
			expect(s.get("X1")).toBe(true);
			await s.cycles(5);
			expect(s.get("X1")).toBe(true);
			await change(s, "a", false);
			expect(s.get("X0")).toBe(true);
		});

		it("combines with a level: ↑a ET b", async () => {
			const s = await run(project([cycle("↑a ET b")]));

			await change(s, "a", true);
			await change(s, "b", true, 3);
			expect(s.get("X1")).toBe(false);
			await change(s, "a", false);
			await change(s, "a", true);
			expect(s.get("X1")).toBe(true);
		});

		it.each(["a", "b"])("combines two edges: ↑a OU ↑b, on %s", async (name) => {
			const s = await run(project([cycle("↑a OU ↑b")]));

			await change(s, name, true);

			expect(s.get("X1")).toBe(true);
		});

		it("applies to a timer: ↑(500ms/X1)", async () => {
			const s = await run(project([cycle("go", "↑(500ms/X1)")]));
			s.set("go", true);
			await s.cycles(1);
			s.set("go", false);

			await s.cycles(4);
			expect(s.get("X1")).toBe(true);
			await s.cycles(2);
			expect(s.get("X0")).toBe(true);
		});

		it("takes the rising branch of an OR divergence ↑a / ↓a", async () => {
			const s = await run(
				project([GrafcetFactory.createOrDivergenceCycle("g", "↑a", "↓a")]),
			);

			await change(s, "a", true);

			expect([s.get("X1"), s.get("X2")]).toEqual([true, false]);
		});

		it("takes the falling branch of an OR divergence", async () => {
			const s = await run(
				project([GrafcetFactory.createOrDivergenceCycle("g", "↑a", "↓a")]),
				{ a: true },
			);

			await change(s, "a", false);

			expect([s.get("X1"), s.get("X2")]).toEqual([false, true]);
		});
	});

	describe("start-up", () => {
		it("gives no edge for an input already true on the first scan", async () => {
			const s = await run(project([cycle("↑a")]), { a: true }, 5);

			expect(s.get("X1")).toBe(false);
		});

		it("gives an edge to another grafcet reading ↑X0 of the initial step", async () => {
			const s = await run(
				project([cycle("FAUX"), cycle("↑X0", "FAUX", 10)]),
				{},
				4,
			);

			expect(s.get("X11")).toBe(true);
		});

		it("does not cross ↑X0 right after the initial step, whose activation precedes its memo", async () => {
			const s = await run(project([cycle("↑X0 OU go")]), {}, 5);
			expect(s.get("X1")).toBe(false);
		});

		it("crosses ↑X0 right after X0 once the step is activated again", async () => {
			const s = await run(project([cycle("↑X0 OU go", "VRAI")]));
			await change(s, "go", true);
			s.set("go", false);

			const x1: boolean[] = [];
			for (let i = 0; i < 4; i++) {
				await s.cycles(1);
				x1.push(s.get("X1") as boolean);
			}

			expect(x1).toEqual([false, true, false, true]);
		});
	});

	describe("one pulse per change", () => {
		it("is lost when it happens while the upstream step is inactive", async () => {
			const s = await run(project([cycle("go", "↑a")]));
			await change(s, "a", true);
			await change(s, "go", true);
			s.set("go", false);
			await s.cycles(3);
			expect(s.get("X1")).toBe(true);

			await change(s, "a", false);
			await change(s, "a", true);

			expect(s.get("X0")).toBe(true);
		});

		it("does not cross two successive transitions", async () => {
			const s = await run(project([cycle("↑a", "↑a")]));

			await change(s, "a", true, 5);

			expect(s.get("X1")).toBe(true);
		});

		it("is read once by the firing, the branch priority and the observation", async () => {
			const built = project([
				GrafcetFactory.createOrDivergenceCycle("g", "↑a", "↑b"),
			]);
			const [observed] =
				compileProject(built)!.observableExpressionVariableIds["g-trans-1"];
			const s = await run(built);
			const observation = () =>
				s.plc
					.getVariablesSnapshot()
					.find((v) => v.getId() === observed.variableId)!
					.getValue();

			s.set("a", true);
			s.set("b", true);
			await s.cycles(1);

			//Both are true: only the branch with priority is taken
			expect([s.get("X1"), s.get("X2")]).toEqual([true, false]);
			expect(observation()).toBe(true);
			await s.cycles(1);
			expect(observation()).toBe(false);
		});

		it("is seen by every occurrence, each with its own memory", async () => {
			const s = await run(project([cycle("↑a"), cycle("↑a", "FAUX", 10)]));

			await change(s, "a", true);

			expect([s.get("X1"), s.get("X11")]).toEqual([true, true]);
		});
	});

	describe("what the edge reads", () => {
		it.each([
			["before", [0, 10]],
			["after", [10, 0]],
		])(
			"sees the step of another grafcet on the next scan, that grafcet running %s",
			async (_order, startNumbers) => {
				const byNumber: Record<number, Grafcet> = {
					0: cycle("go"),
					10: cycle("↑X1", "FAUX", 10),
				};
				const s = await run(project(startNumbers.map((n) => byNumber[n])));

				await change(s, "go", true);
				expect([s.get("X1"), s.get("X11")]).toEqual([true, false]);
				await s.cycles(1);
				expect(s.get("X11")).toBe(true);
			},
		);

		it("sees a variable written by a program scanned later on the next scan", async () => {
			const built = project(
				[cycle("↑M")],
				[...inputs("a"), VariableFactory.createMemoryBool("M")],
			);
			const [section] = built.main.sections;
			const elements = [
				createRailTerminalElement(0),
				createContactElement("a", "NO", 0, 1),
				createCoilElement("M", "normal", 0, 3),
			];
			built.main.addElements(section.id, elements);
			built.main.addConnections(section.id, wireInSeries(elements));
			const s = await run(built);

			await change(s, "a", true);
			expect([s.get("M"), s.get("X1")]).toEqual([true, false]);
			await s.cycles(1);
			expect(s.get("X1")).toBe(true);
		});

		it("sees the forced value of a variable", async () => {
			const built = project([cycle("↑a")]);
			const variable = built.variables.find((v) => v.mnemonic === "a")!;
			const s = await run(built);

			s.plc.forceVariable(variable.id, true);
			await s.cycles(1);

			expect(s.get("X1")).toBe(true);
		});
	});

	describe("dialect", () => {
		it("keeps working through a FR → EN → FR round trip", async () => {
			const expression = "↑(a ET NON b) OU ↓(go OU FAUX)";
			const built = project([cycle(expression)]);
			const [transition] = Object.values(
				Object.values(built.grafcets)[0].transitions,
			);

			built.setDialect(Dialect.EN);
			expect(transition.data.expression).toBe(
				"↑(a AND NOT b) OR ↓(go OR FALSE)",
			);
			const english = compileToPLC(built, 100, Dialect.EN);
			expect(english).not.toBeNull();

			built.setDialect(Dialect.FR);
			expect(transition.data.expression).toBe(expression);
			const s = await run(built);
			await change(s, "a", true);
			expect(s.get("X1")).toBe(true);
		});
	});
});
