import {
	ActionExecutionMode,
	ActionType,
} from "@/schemas/grafcet/action.schema";
import ActionBuilder from "@/schemas/grafcet/builders/action.builder";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import Project from "@/schemas/project/project.schema";
import Variable from "@/schemas/variable/variable.schema";
import { actionLink } from "@tests/utils/grafcet-factory";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import PlcScenario from "@tests/utils/plc-scenario";
import { ProjectFactory } from "@tests/utils/project-factory";
import { compilePipelineDetailed } from "@tests/utils/test-helpers";
import { VariableFactory } from "@tests/utils/variable-factory";
import { compareSimulatorAndVm } from "@tests/utils/vm-conformity";

const INPUTS = ["a", "b", "c", "d", "e"];

function buildProject(
	grafcets: Grafcet[],
	variables: Variable[] = [],
): Project {
	return ProjectFactory.create(
		[
			...INPUTS.map((name) => VariableFactory.createLogicInput(name)),
			...variables,
		],
		grafcets,
	);
}

/** 0 -a-> M1 -b-> 1 -c-> 0, the expansion of M1 being E -d-> 10 -e-> S. */
const caller = () =>
	buildMacroGrafcet({
		id: "main",
		initials: [0],
		macros: { m: "exp1" },
		transitions: [
			["0", "a", "m"],
			["m", "b", "1"],
			["1", "c", "0"],
		],
	});
const expansion = () =>
	buildMacroGrafcet({
		id: "exp1",
		macroNumber: 1,
		transitions: [
			["E", "d", "10"],
			["10", "e", "S"],
		],
	});

function addAction(
	grafcet: Grafcet,
	stepKey: string,
	id: string,
	expression: string,
	executionMode: ActionExecutionMode,
	type: ActionType = ActionType.NUMERIC_VARIABLE,
) {
	grafcet.actions[id] = new ActionBuilder()
		.id(id)
		.expression(expression)
		.type(type)
		.executionMode(executionMode)
		.build();
	grafcet.connections.push(actionLink("step", `${grafcet.id}-${stepKey}`, id));
}

describe("Macro-steps simulation", () => {
	let scenario: PlcScenario | null = null;

	beforeEach(() => {
		jest.useFakeTimers();
		VariableFactory.reset();
		ProjectFactory.reset();
	});

	afterEach(() => {
		scenario?.stop();
		scenario = null;
		jest.useRealTimers();
	});

	const start = async (project: Project) => {
		const pipeline = compilePipelineDetailed(project);
		expect(pipeline.analysis.issues).toEqual([]);
		scenario = new PlcScenario(project);
		await scenario.cycles(3);
		return scenario;
	};

	const expectActive = (plc: PlcScenario, active: string[], all: string[]) => {
		expect(all.filter((name) => plc.get(name) === true)).toEqual(active);
	};

	const SIMPLE = ["X0", "X1", "XM1", "XE1", "X10", "XS1"];

	/** Sets one input alone for a few scans. */
	const pulse = async (plc: PlcScenario, input: string) => {
		plc.set(input, true);
		await plc.cycles(3);
		plc.set(input, false);
		await plc.cycles(1);
	};

	it("enters the macro by its entry step, runs it and leaves by its exit step", async () => {
		const plc = await start(buildProject([caller(), expansion()]));
		expectActive(plc, ["X0"], SIMPLE);

		await pulse(plc, "a");
		expectActive(plc, ["XM1", "XE1"], SIMPLE);

		// The transition downstream of the macro-step waits for the exit step
		await pulse(plc, "b");
		expectActive(plc, ["XM1", "XE1"], SIMPLE);

		await pulse(plc, "d");
		expectActive(plc, ["XM1", "X10"], SIMPLE);

		await pulse(plc, "e");
		expectActive(plc, ["XM1", "XS1"], SIMPLE);

		await pulse(plc, "b");
		expectActive(plc, ["X1"], SIMPLE);

		await pulse(plc, "c");
		expectActive(plc, ["X0"], SIMPLE);
	});

	it.each([
		["after", false],
		["before", true],
	])(
		"gives the same situation and edge actions with the expansion declared %s its caller",
		async (_label, expansionFirst) => {
			const main = caller();
			const sub = expansion();
			addAction(
				sub,
				"E",
				"rise",
				"risen := risen + 1",
				ActionExecutionMode.RISING_EDGE,
			);
			addAction(
				sub,
				"S",
				"fall",
				"fallen := fallen + 1",
				ActionExecutionMode.FALLING_EDGE,
			);
			const plc = await start(
				buildProject(expansionFirst ? [sub, main] : [main, sub], [
					VariableFactory.createMemoryInt("risen"),
					VariableFactory.createMemoryInt("fallen"),
				]),
			);

			for (const input of ["a", "d", "e", "b", "c", "a", "d", "e", "b"])
				await pulse(plc, input);

			expect(plc.get("risen")).toBe(2);
			expect(plc.get("fallen")).toBe(2);
		},
	);

	it("lets another grafcet read the macro activity", async () => {
		const observer = buildMacroGrafcet({
			id: "observer",
			initials: [20],
			transitions: [
				["20", "XM1", "21"],
				["21", "NON XM1", "20"],
			],
		});
		const plc = await start(buildProject([observer, caller(), expansion()]));

		await pulse(plc, "a");
		expectActive(plc, ["X21"], ["X20", "X21"]);

		for (const input of ["d", "e", "b"]) await pulse(plc, input);
		expectActive(plc, ["X20"], ["X20", "X21"]);
	});

	it("synchronises a macro with a parallel branch through AND junctions", async () => {
		const main = buildMacroGrafcet({
			id: "main",
			initials: [0],
			macros: { m: "exp1" },
			transitions: [
				["0", "a", ["m", "2"]],
				[["m", "2"], "b", "0"],
			],
		});
		const plc = await start(buildProject([main, expansion()]));
		const all = ["X0", "X2", "XE1", "X10", "XS1"];

		await pulse(plc, "a");
		expectActive(plc, ["X2", "XE1"], all);
		await pulse(plc, "b");
		expectActive(plc, ["X2", "XE1"], all);
		await pulse(plc, "d");
		await pulse(plc, "e");
		await pulse(plc, "b");
		expectActive(plc, ["X0"], all);
	});

	it("reaches a macro and leaves it through OR junctions", async () => {
		const main = buildMacroGrafcet({
			id: "main",
			initials: [0],
			macros: { m: "exp1" },
			transitions: [
				["0", "a ET NON b", "m"],
				["0", "b ET NON a", "2"],
				["2", "c", "m"],
				["m", "a ET NON b", "0"],
				["m", "b ET NON a", "2"],
			],
		});
		const plc = await start(buildProject([main, expansion()]));
		const all = ["X0", "X2", "XE1", "X10", "XS1"];

		await pulse(plc, "b");
		expectActive(plc, ["X2"], all);
		await pulse(plc, "c");
		expectActive(plc, ["XE1"], all);
		await pulse(plc, "d");
		await pulse(plc, "e");
		await pulse(plc, "b");
		expectActive(plc, ["X2"], all);
	});

	it("keeps the outer macro active while a nested one is", async () => {
		const outer = buildMacroGrafcet({
			id: "exp1",
			macroNumber: 1,
			macros: { inner: "exp2" },
			transitions: [
				["E", "d", "inner"],
				["inner", "e", "S"],
			],
		});
		const inner = buildMacroGrafcet({
			id: "exp2",
			macroNumber: 2,
			transitions: [["E", "c", "S"]],
		});
		const plc = await start(buildProject([caller(), outer, inner]));
		const all = ["X0", "X1", "XM1", "XE1", "XS1", "XM2", "XE2", "XS2"];

		await pulse(plc, "a");
		expectActive(plc, ["XM1", "XE1"], all);
		await pulse(plc, "d");
		expectActive(plc, ["XM1", "XM2", "XE2"], all);
		await pulse(plc, "c");
		expectActive(plc, ["XM1", "XM2", "XS2"], all);
		await pulse(plc, "e");
		expectActive(plc, ["XM1", "XS1"], all);
		await pulse(plc, "b");
		expectActive(plc, ["X1"], all);
	});

	/** An expansion holding, besides its entry-exit path, a loop started by an initial step. */
	const expansionWithLoop = () =>
		buildMacroGrafcet({
			id: "exp1",
			macroNumber: 1,
			initials: [12],
			transitions: [
				["E", "d", "S"],
				["12", "e", "13"],
				["13", "c", "12"],
			],
		});

	it("activates the initial steps of an expansion on the first scan only", async () => {
		const plc = await start(buildProject([caller(), expansionWithLoop()]));
		const all = ["X0", "XM1", "X12", "X13"];
		expectActive(plc, ["X0", "XM1", "X12"], all);

		await pulse(plc, "e");

		expectActive(plc, ["X0", "XM1", "X13"], all);
	});

	it("keeps the macro active after the exit while another step of the expansion is", async () => {
		const plc = await start(buildProject([caller(), expansionWithLoop()]));
		const all = ["X0", "X1", "XM1", "XE1", "XS1", "X12"];

		await pulse(plc, "a");
		await pulse(plc, "d");
		await pulse(plc, "b");

		expectActive(plc, ["X1", "XM1", "X12"], all);
	});

	it("does not prime the caller again while only the expansion is active", async () => {
		const plc = await start(buildProject([caller(), expansion()]));

		await pulse(plc, "a");
		await plc.cycles(10);

		expectActive(plc, ["XM1", "XE1"], SIMPLE);
	});

	it("runs the same way on the embedded virtual machine", () => {
		const main = caller();
		const sub = expansion();
		addAction(
			sub,
			"10",
			"level",
			"q",
			ActionExecutionMode.CONTINUOUS,
			ActionType.BOOLEAN_VARIABLE,
		);
		const pipeline = compilePipelineDetailed(
			buildProject([main, sub], [VariableFactory.createLogicOutput("q")]),
		);

		const report = compareSimulatorAndVm(pipeline.compilation.result!, {
			cycles: 600,
			seed: 1,
			changeProbability: 0.3,
		});

		expect(report.mismatches).toEqual([]);
		expect(report.vmFaultCycle).toBe(report.simulatorFaultCycle);
		expect(report.distinctStates).toBeGreaterThan(3);
	});

	it.each([
		[1, 0.1],
		[2, 0.3],
	])(
		"runs nested macros the same way on the embedded virtual machine (seed %i)",
		(seed, changeProbability) => {
			const outer = buildMacroGrafcet({
				id: "exp1",
				macroNumber: 1,
				macros: { inner: "exp2" },
				initials: [12],
				transitions: [
					["E", "a", "inner"],
					["inner", "b", "S"],
					//A loop of its own, started on the first scan
					["12", "c", "13"],
					["13", "d", "12"],
				],
			});
			const inner = buildMacroGrafcet({
				id: "exp2",
				macroNumber: 2,
				transitions: [["E", "c", "S"]],
			});
			const observer = buildMacroGrafcet({
				id: "observer",
				initials: [30],
				transitions: [
					["30", "XM1 ET ↑XS2", "31"],
					["31", "NON XM2", "32"],
					["32", "NON XM1 OU ↓XE2", "30"],
				],
			});
			addAction(
				outer,
				"13",
				"level",
				"q",
				ActionExecutionMode.CONTINUOUS,
				ActionType.BOOLEAN_VARIABLE,
			);
			addAction(
				inner,
				"E",
				"rise",
				"risen := risen + 1",
				ActionExecutionMode.RISING_EDGE,
			);
			addAction(
				inner,
				"S",
				"fall",
				"fallen := fallen + 1",
				ActionExecutionMode.FALLING_EDGE,
			);
			const pipeline = compilePipelineDetailed(
				buildProject(
					[caller(), outer, inner, observer],
					[
						VariableFactory.createLogicOutput("q"),
						VariableFactory.createMemoryInt("risen"),
						VariableFactory.createMemoryInt("fallen"),
					],
				),
			);
			expect(pipeline.analysis.issues).toEqual([]);

			const report = compareSimulatorAndVm(pipeline.compilation.result!, {
				cycles: 600,
				seed,
				changeProbability,
			});

			expect(report.mismatches).toEqual([]);
			expect(report.vmFaultCycle).toBe(report.simulatorFaultCycle);
			expect([...report.reached]).toEqual(
				expect.arrayContaining([
					"XM2",
					"XE2",
					"XS2",
					"XS1",
					"X12",
					"X13",
					"X31",
					"X32",
					"q",
					"risen",
					"fallen",
				]),
			);
		},
	);
});
