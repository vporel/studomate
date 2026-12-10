import Variable from "@/schemas/variable/variable.schema";
import {
	ActionExecutionMode,
	ActionType,
} from "@/schemas/grafcet/action.schema";
import ActionBuilder from "@/schemas/grafcet/builders/action.builder";
import { actionLink } from "@tests/utils/grafcet-factory";
import ProjectAnalyser from "@/project-analyser/project.analyser";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import { ProjectFactory } from "@tests/utils/project-factory";
import { VariableFactory } from "@tests/utils/variable-factory";

const caller = (macros: Record<string, string> = { m: "exp1" }) => {
	const [first, second] = Object.keys(macros);
	return buildMacroGrafcet({
		id: "main",
		initials: [0],
		macros,
		transitions: second
			? [
					["0", "VRAI", first],
					[first, "VRAI", second],
					[second, "VRAI", "0"],
				]
			: [
					["0", "VRAI", first],
					[first, "VRAI", "0"],
				],
	});
};
const expansion = (id = "exp1", macroNumber = 1) =>
	buildMacroGrafcet({ id, macroNumber, transitions: [["E", "VRAI", "S"]] });

const analyse = (...grafcets: Grafcet[]) =>
	ProjectAnalyser.analyse(ProjectFactory.createWithGrafcets(grafcets));
const codes = (...grafcets: Grafcet[]) =>
	analyse(...grafcets).issues.map((issue) => issue.code);

describe("Macro-step analysis", () => {
	it("accepts a macro-step and its expansion without any initial step", () => {
		expect(analyse(caller(), expansion()).issues).toEqual([]);
	});

	it("generates the XM, XE and XS variables of an expansion", () => {
		const { generatedVariables } = analyse(caller(), expansion());

		expect(
			generatedVariables
				.map((v) => [v.mnemonic, v.id])
				.filter(([, id]) => id.startsWith("grafcet-exp1")),
		).toEqual([
			["XE1", "grafcet-exp1-entry"],
			["XS1", "grafcet-exp1-exit"],
			["XM1", "grafcet-exp1-macro"],
		]);
	});

	it("does not analyse an orphan expansion", () => {
		const orphan = expansion("orphan", 9);
		orphan.connections = [];

		expect(codes(caller(), expansion(), orphan)).toEqual([]);
	});

	it("reports a macro-step without expansion", () => {
		expect(codes(caller({ m: "missing" }))).toEqual([
			"MACRO_STEP_EXPANSION_MISSING",
		]);
	});

	it.each([
		["", "MACRO_STEP_NUMBER_EMPTY"],
		[-1, "MACRO_STEP_NUMBER_NOT_POSITIVE_INTEGER"],
		[1.5, "MACRO_STEP_NUMBER_NOT_POSITIVE_INTEGER"],
	] as const)("reports the macro number %p", (macroNumber, code) => {
		const sub = expansion();
		sub.macroNumber = macroNumber;

		expect(codes(caller(), sub)).toContain(code);
	});

	it("reports two macros of the project carrying the same number", () => {
		const issues = analyse(
			caller({ a: "exp1", b: "exp2" }),
			expansion("exp1", 3),
			expansion("exp2", 3),
		).issues;

		expect(issues.map((i) => i.code)).toEqual([
			"PROJECT_DUPLICATE_MACRO_NUMBER",
		]);
		expect(issues[0].params).toEqual({
			macroNumber: 3,
			grafcetNames: '"exp1", "exp2"',
		});
	});

	it("reports an expansion shared by two macro-steps", () => {
		expect(codes(caller({ a: "exp1", b: "exp1" }), expansion())).toContain(
			"MACRO_STEP_EXPANSION_SHARED",
		);
	});

	it("reports expansions containing each other, though nothing executes them", () => {
		const looping = (id: string, macroNumber: number, target: string) =>
			buildMacroGrafcet({
				id,
				macroNumber,
				macros: { m: target },
				transitions: [
					["E", "VRAI", "m"],
					["m", "VRAI", "S"],
				],
			});

		expect(codes(looping("a", 1, "b"), looping("b", 2, "a"))).toEqual([
			"MACRO_EXPANSION_CYCLE",
			"MACRO_EXPANSION_CYCLE",
		]);
	});

	it("reports an expansion without exactly one entry and one exit step", () => {
		const sub = expansion();
		delete sub.steps["exp1-S"].data.macroRole;
		sub.steps["exp1-S"].data.number = 10;

		expect(codes(caller(), sub)).toContain("MACRO_EXPANSION_ENTRY_EXIT_COUNT");
	});

	it("reports a macro-step without links like a step", () => {
		const main = caller();
		main.connections = main.connections.filter(
			(c) => c.source.id !== "main-m" && c.target.id !== "main-m",
		);
		const macroIssues = analyse(main, expansion()).issues.filter(
			(i) => i.source.sourceType === "grafcet-macro-step",
		);

		expect(macroIssues.map((i) => i.code)).toEqual([
			"STEP_NO_PREDECESSOR",
			"STEP_NO_SUCCESSOR",
		]);
		expect(macroIssues[0].source.parentId).toBe("main");
	});

	it("requires an initial step in a standard grafcet only", () => {
		const main = caller();
		main.steps["main-0"].data.initial = false;

		expect(codes(main, expansion())).toContain("GRAFCET_NO_INITIAL_STEP");
	});

	it("does not take the exit step of a looping expansion for a dead end", () => {
		const sub = buildMacroGrafcet({
			id: "exp1",
			macroNumber: 1,
			transitions: [
				["E", "VRAI", "10"],
				["10", "a", "11"],
				["11", "VRAI", "10"],
				["10", "NON a", "S"],
			],
		});
		const project = ProjectFactory.create(
			[VariableFactory.createLogicInput("a")],
			[caller(), sub],
		);

		expect(ProjectAnalyser.analyse(project).issues).toEqual([]);
	});

	it("reports a user variable taking the name of a macro variable", () => {
		const project = ProjectFactory.create(
			[VariableFactory.createMemoryBool("XM1")],
			[caller(), expansion()],
		);

		expect(
			ProjectAnalyser.analyse(project).issues.map((i) => i.code),
		).toContain("GRAFCET_STEP_VARIABLE_NAME_CONFLICT");
	});

	it("keeps the entry, exit and macro variables read-only", () => {
		for (const mnemonic of ["XE1", "XS1", "XM1"]) {
			const sub = buildMacroGrafcet({
				id: "exp1",
				macroNumber: 1,
				transitions: [["E", "VRAI", "S"]],
			});
			sub.actions.a = new ActionBuilder()
				.id("a")
				.expression(mnemonic)
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.CONTINUOUS)
				.build();
			sub.connections.push(actionLink("step", "exp1-E", "a"));

			expect(codes(caller(), sub)).toContain("ACTION_STEP_VARIABLE_READONLY");
		}
	});

	/** The codes of a project where a step of `host` sets the variable `mnemonic`. */
	const codesWhenWriting = (
		hostId: "main" | "exp1" | "other",
		mnemonic: string,
		{ excludeOther = false, variables = [] as Variable[] } = {},
	) => {
		const grafcets = {
			main: caller(),
			exp1: expansion(),
			other: buildMacroGrafcet({
				id: "other",
				initials: [20],
				transitions: [
					["20", "VRAI", "21"],
					["21", "VRAI", "20"],
				],
			}),
		};
		grafcets.other.excludedFromExecution = excludeOther;
		const host = grafcets[hostId];
		host.actions.w = new ActionBuilder()
			.id("w")
			.expression(mnemonic)
			.type(ActionType.BOOLEAN_VARIABLE)
			.executionMode(ActionExecutionMode.SET)
			.build();
		const stepKey = { main: "0", exp1: "E", other: "20" }[hostId];
		host.connections.push(actionLink("step", `${hostId}-${stepKey}`, "w"));
		return ProjectAnalyser.analyse(
			ProjectFactory.create(
				[VariableFactory.createLogicInput("a"), ...variables],
				Object.values(grafcets),
			),
		).issues.map((i) => i.code);
	};

	it.each([
		["main", "XE1"],
		["main", "XS1"],
		["main", "X20"],
		["exp1", "X0"],
		["other", "XM1"],
	] as const)(
		"keeps the step variables of other grafcets read-only: %s writing %s",
		(hostId, mnemonic) => {
			expect(codesWhenWriting(hostId, mnemonic)).toContain(
				"ACTION_STEP_VARIABLE_READONLY",
			);
		},
	);

	it("lets a user variable take a step name that only an excluded grafcet has", () => {
		expect(
			codesWhenWriting("main", "X20", {
				excludeOther: true,
				variables: [VariableFactory.createMemoryBool("X20")],
			}),
		).not.toContain("ACTION_STEP_VARIABLE_READONLY");
	});
});
