import { Dialect } from "@/expression-language/dialect.enum";
import { ProjectAnalyserIssueSource } from "@/project-analyser/project.analyser.issue";
import {
	ArithmeticBlockParams,
	createArithmeticBlockElement,
} from "@/schemas/ladder/block.schema";
import Variable from "@/schemas/variable/variable.schema";
import buildAnalysisEnvironment from "@/project-analyser/analysis-environment";
import ArithmeticBlockAnalyser from "./arithmetic-block.analyser";

describe("ArithmeticBlockAnalyser", () => {
	const source: ProjectAnalyserIssueSource = {
		sourceType: "ladder-block",
		sourceId: "b1",
	};

	function analyse(
		params: ArithmeticBlockParams,
		...variables: Variable[]
	): string[] {
		return ArithmeticBlockAnalyser.analyse(
			createArithmeticBlockElement(0, 0, params),
			source,
			Dialect.FR,
			buildAnalysisEnvironment(variables, Dialect.FR),
		).map((i) => i.code);
	}

	const ints = (...names: string[]) =>
		names.map(
			(n, i) =>
				new Variable({
					id: `v${i}`,
					mnemonic: n,
					zone: "memory",
					type: "INT",
					dialect: Dialect.FR,
				}),
		);

	it("signale les pinoches vides", () => {
		expect(analyse({ in1: "", in2: "", out: "", operator: "+" })).toEqual([
			"BLOCK_ARITHMETIC_IN1_EMPTY",
			"BLOCK_ARITHMETIC_IN2_EMPTY",
			"BLOCK_ARITHMETIC_OUT_EMPTY",
		]);
	});

	it("signale un opérateur invalide avec sa valeur", () => {
		const issues = ArithmeticBlockAnalyser.analyse(
			createArithmeticBlockElement(0, 0, {
				in1: "a",
				in2: "b",
				out: "c",
				operator: "%" as ArithmeticBlockParams["operator"],
			}),
			source,
			Dialect.FR,
			buildAnalysisEnvironment(ints("a", "b", "c"), Dialect.FR),
		);

		expect(issues.map((i) => i.code)).toEqual([
			"BLOCK_ARITHMETIC_OPERATOR_INVALID",
		]);
		expect(issues[0].params).toEqual({ operator: "%" });
	});

	it("accepte out := in1 + in2 sur des entiers", () => {
		expect(
			analyse(
				{ in1: "A", in2: "B", out: "C", operator: "+" },
				...ints("A", "B", "C"),
			),
		).toEqual([]);
	});

	it("accepte un littéral numérique en opérande", () => {
		expect(
			analyse({ in1: "A", in2: "10", out: "A", operator: "*" }, ...ints("A")),
		).toEqual([]);
	});

	it("signale BLOCK_ARITHMETIC_INPUT_NOT_ALLOWED pour une expression en opérande", () => {
		expect(
			analyse(
				{ in1: "A + 1", in2: "B", out: "C", operator: "+" },
				...ints("A", "B", "C"),
			),
		).toEqual(["BLOCK_ARITHMETIC_INPUT_NOT_ALLOWED"]);
	});

	it("signale BLOCK_ARITHMETIC_OUT_NOT_A_VARIABLE pour un littéral en cible", () => {
		expect(
			analyse(
				{ in1: "A", in2: "B", out: "3", operator: "+" },
				...ints("A", "B"),
			),
		).toEqual(["BLOCK_ARITHMETIC_OUT_NOT_A_VARIABLE"]);
	});

	it("signale BLOCK_ARITHMETIC_INVALID pour des opérandes non numériques", () => {
		const bools = ["A", "B", "C"].map(
			(n, i) =>
				new Variable({
					id: `v${i}`,
					mnemonic: n,
					zone: "memory",
					type: "BOOL",
					dialect: Dialect.FR,
				}),
		);
		expect(
			analyse({ in1: "A", in2: "B", out: "C", operator: "+" }, ...bools),
		).toEqual(["BLOCK_ARITHMETIC_INVALID"]);
	});

	it("signale BLOCK_ARITHMETIC_INVALID quand la cible n'existe pas", () => {
		expect(
			analyse(
				{ in1: "A", in2: "B", out: "Inconnue", operator: "+" },
				...ints("A", "B"),
			),
		).toEqual(["BLOCK_ARITHMETIC_INVALID"]);
	});

	it.each([
		[
			{ in1: "↑A", in2: "B", out: "C", operator: "+" as const },
			"BLOCK_ARITHMETIC_INPUT_NOT_ALLOWED",
		],
		[
			{ in1: "A", in2: "↓B", out: "C", operator: "+" as const },
			"BLOCK_ARITHMETIC_INPUT_NOT_ALLOWED",
		],
		[
			{ in1: "A", in2: "B", out: "↑C", operator: "+" as const },
			"BLOCK_ARITHMETIC_OUT_NOT_A_VARIABLE",
		],
	])("refuse un front sur une pinoche : %o", (params, code) => {
		expect(analyse(params, ...ints("A", "B", "C"))).toEqual([code]);
	});
});
