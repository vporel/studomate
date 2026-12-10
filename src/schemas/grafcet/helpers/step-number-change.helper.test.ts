import { Dialect } from "@/expression-language/dialect.enum";
import StepReferralSourceBuilder from "@/schemas/grafcet/builders/step-referral-source.builder";
import StepReferralTargetBuilder from "@/schemas/grafcet/builders/step-referral-target.builder";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import StepNumberChangeHelper from "./step-number-change.helper";

const stepData = (number: number | "", macroRole?: "entry" | "exit") =>
	({ number, initial: false, macroRole }) as any;

describe("StepNumberChangeHelper.toMnemonicRenames / invert", () => {
	const changes = [
		{ kind: "step", from: 5, to: 7 },
		{ kind: "macro", from: 1, to: 2 },
		{ kind: "macro-entry", from: 1, to: 2 },
		{ kind: "macro-exit", from: 1, to: 2 },
	] as const;

	it("maps each kind to its activity variable", () => {
		expect(StepNumberChangeHelper.toMnemonicRenames([...changes])).toEqual({
			X5: "X7",
			XM1: "XM2",
			XE1: "XE2",
			XS1: "XS2",
		});
	});

	it("inverts the changes", () => {
		expect(StepNumberChangeHelper.invert([changes[0]])).toEqual([
			{ kind: "step", from: 7, to: 5 },
		]);
	});
});

describe("StepNumberChangeHelper.forStep", () => {
	const main = buildMacroGrafcet({
		id: "main",
		transitions: [
			["0", "VRAI", "1"],
			["1", "VRAI", "0"],
		],
	});
	const other = buildMacroGrafcet({
		id: "other",
		transitions: [["20", "VRAI", "20"]],
	});
	const programs = { main, other };

	it("follows a step taking a free number", () => {
		expect(
			StepNumberChangeHelper.forStep(stepData(1), stepData(5), main, programs),
		).toEqual([{ kind: "step", from: 1, to: 5 }]);
	});

	it.each([
		["an emptied number", stepData(1), stepData("")],
		["a number that was empty", stepData(""), stepData(5)],
		["an unchanged number", stepData(1), stepData(1)],
		["a number held in the grafcet", stepData(1), stepData(0)],
		["a number held in another grafcet", stepData(1), stepData(20)],
		["an entry step", stepData(1, "entry"), stepData(5)],
	])("follows nothing for %s", (_label, previous, next) => {
		expect(
			StepNumberChangeHelper.forStep(previous, next, main, programs),
		).toEqual([]);
	});
});

describe("StepNumberChangeHelper.forMacro", () => {
	const expansion = buildMacroGrafcet({
		id: "exp",
		macroNumber: 1,
		transitions: [["E", "VRAI", "S"]],
	});
	const rival = buildMacroGrafcet({
		id: "rival",
		macroNumber: 3,
		transitions: [["E", "VRAI", "S"]],
	});
	const programs = { exp: expansion, rival };

	it("follows the macro-step, entry and exit of the expansion", () => {
		expect(StepNumberChangeHelper.forMacro(expansion, 2, programs)).toEqual([
			{ kind: "macro", from: 1, to: 2 },
			{ kind: "macro-entry", from: 1, to: 2 },
			{ kind: "macro-exit", from: 1, to: 2 },
		]);
	});

	it.each([
		["an emptied number", ""],
		["an unchanged number", 1],
		["a number held by another expansion", 3],
	])("follows nothing for %s", (_label, next) => {
		expect(
			StepNumberChangeHelper.forMacro(expansion, next as number | "", programs),
		).toEqual([]);
	});

	it("follows nothing when the expansion had no number", () => {
		const unnumbered = buildMacroGrafcet({
			id: "u",
			macroNumber: 1,
			transitions: [["E", "VRAI", "S"]],
		});
		unnumbered.macroNumber = "";

		expect(StepNumberChangeHelper.forMacro(unnumbered, 4, {})).toEqual([]);
	});
});

describe("Grafcet.followStepNumberChanges", () => {
	function build() {
		const grafcet = buildMacroGrafcet({
			id: "main",
			transitions: [
				["0", "X5 ET XM5 ET X50", "5"],
				["5", "VRAI", "0"],
			],
		});
		grafcet.stepsReferralsSources["s"] = new StepReferralSourceBuilder()
			.id("s")
			.targetStepNumber(5)
			.build();
		grafcet.stepsReferralsTargets["t"] = new StepReferralTargetBuilder()
			.id("t")
			.sourceStepNumber(5)
			.sourceKind("macro")
			.build();
		return grafcet;
	}

	it("rewrites the expressions and the referrals of the renumbered step", () => {
		const grafcet = build();

		grafcet.followStepNumberChanges(
			[{ kind: "step", from: 5, to: 7 }],
			Dialect.FR,
		);

		expect(grafcet.transitions["main-t0"].data.expression).toBe(
			"X7 ET XM5 ET X50",
		);
		expect(grafcet.stepsReferralsSources["s"].data.targetStepNumber).toBe(7);
		expect(grafcet.stepsReferralsTargets["t"].data.sourceStepNumber).toBe(5);
	});

	it("only rewrites the referrals of the renumbered kind", () => {
		const grafcet = build();

		grafcet.followStepNumberChanges(
			[{ kind: "macro", from: 5, to: 6 }],
			Dialect.FR,
		);

		expect(grafcet.transitions["main-t0"].data.expression).toBe(
			"X5 ET XM6 ET X50",
		);
		expect(grafcet.stepsReferralsSources["s"].data.targetStepNumber).toBe(5);
		expect(grafcet.stepsReferralsTargets["t"].data.sourceStepNumber).toBe(6);
	});
});
