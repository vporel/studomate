import MacroStepHelper from "@/schemas/grafcet/helpers/macro-step.helper";
import StepReferralSourceBuilder from "@/schemas/grafcet/builders/step-referral-source.builder";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import { ProjectFactory } from "@tests/utils/project-factory";
import MacroExpansionDuplicator from "./macro-expansion-duplicator";

const projectWithNestedMacro = () => {
	const outer = buildMacroGrafcet({
		id: "outer",
		macroNumber: 1,
		macros: { m: "inner" },
		transitions: [
			["E", "t1/X10/5s", "10"],
			["10", "XE1 ET XM2", "m"],
			["m", "X20", "12"],
			["12", "XS2", "S"],
		],
	});
	outer.stepsReferralsSources.r = new StepReferralSourceBuilder()
		.id("r")
		.targetStepNumber(2)
		.targetKind("macro")
		.build();
	const inner = buildMacroGrafcet({
		id: "inner",
		macroNumber: 2,
		transitions: [
			["E", "X10", "20"],
			["20", "XS2", "S"],
		],
	});
	return ProjectFactory.createWithGrafcets([outer, inner]);
};

describe("MacroExpansionDuplicator", () => {
	it("returns null without such an expansion", () => {
		const project = projectWithNestedMacro();

		expect(MacroExpansionDuplicator.duplicate(project, "missing")).toBeNull();
		expect(Object.keys(project.grafcets)).toHaveLength(2);
	});

	it("copies the expansion and its nested ones as new macros", () => {
		const project = projectWithNestedMacro();

		const copy = MacroExpansionDuplicator.duplicate(project, "outer")!;

		const nested = MacroStepHelper.getNestedExpansions(copy, project.programs);
		expect(copy.macroNumber).toBe(3);
		expect(copy.name).toBe("Expansion_M3");
		expect(nested.map((g) => g.macroNumber)).toEqual([4]);
		expect(nested[0].id).not.toBe("inner");
		expect(Object.keys(project.grafcets)).toHaveLength(4);
	});

	it("numbers the copied steps from macro × 10 and follows them in the copy", () => {
		const project = projectWithNestedMacro();

		const copy = MacroExpansionDuplicator.duplicate(project, "outer")!;
		const [nested] = MacroStepHelper.getNestedExpansions(
			copy,
			project.programs,
		);
		const numbers = (g: typeof copy) =>
			Object.values(g.steps).flatMap((s) =>
				s.data.number === "" ? [] : [s.data.number],
			);
		const expressions = (g: typeof copy) =>
			Object.values(g.transitions).map((t) => t.data.expression);

		expect(numbers(copy)).toEqual([30, 31]);
		expect(numbers(nested)).toEqual([40]);
		expect(expressions(copy)).toEqual([
			"t1/X30/5s",
			"XE3 ET XM4",
			"X40",
			"XS4",
		]);
		expect(expressions(nested)).toEqual(["X30", "XS4"]);
		expect(Object.values(copy.stepsReferralsSources)[0].data).toEqual({
			targetStepNumber: 4,
			targetKind: "macro",
		});
	});

	it("gives new ids to the elements, keeping the links and leaving the source as it was", () => {
		const project = projectWithNestedMacro();
		const source = project.getGrafcet("outer")!;
		const before = JSON.stringify(source);

		const copy = MacroExpansionDuplicator.duplicate(project, "outer")!;

		const ids = new Set(copy.getAllElements().map((e) => e.id));
		expect(source.getAllElements().some((e) => ids.has(e.id))).toBe(false);
		expect(copy.connections).toHaveLength(source.connections.length);
		expect(
			copy.connections.every(
				(c) => ids.has(c.source.id) && ids.has(c.target.id),
			),
		).toBe(true);
		expect(JSON.stringify(source)).toBe(before);
	});

	it("skips the step numbers used by another grafcet", () => {
		const project = ProjectFactory.createWithGrafcets([
			buildMacroGrafcet({
				id: "main",
				transitions: [["20", "VRAI", "21"]],
			}),
			buildMacroGrafcet({
				id: "exp",
				macroNumber: 1,
				transitions: [
					["E", "VRAI", "10"],
					["10", "VRAI", "11"],
					["11", "VRAI", "S"],
				],
			}),
		]);

		const copy = MacroExpansionDuplicator.duplicate(project, "exp")!;

		const numbers = Object.values(copy.steps)
			.map((step) => step.data.number)
			.filter((n) => n !== "");
		expect(copy.macroNumber).toBe(2);
		expect(numbers.sort()).toEqual([22, 23]);
	});

	it("leaves a macro-step closing a cycle unlinked", () => {
		const project = ProjectFactory.createWithGrafcets([
			buildMacroGrafcet({
				id: "self",
				macroNumber: 1,
				macros: { m: "self" },
				transitions: [],
			}),
		]);

		const copy = MacroExpansionDuplicator.duplicate(project, "self")!;

		expect(copy.getMacroSteps()[0].data.expansionId).toBe("");
	});
});
