import { Dialect } from "@/expression-language/dialect.enum";
import { analyserEnvironment } from "@tests/utils/test-helpers";
import ConnectionBuilder from "@/schemas/grafcet/builders/connection.builder";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import JunctionOrEndBuilder from "@/schemas/grafcet/builders/junction-or-end.builder";
import StepReferralSourceBuilder from "@/schemas/grafcet/builders/step-referral-source.builder";
import StepBuilder from "@/schemas/grafcet/builders/step.builder";
import TransitionBuilder from "@/schemas/grafcet/builders/transition.builder";
import StepReferralSourceAnalyser from "./step-referral-source.analyser";

describe("StepReferralSourceAnalyser", () => {
	const analyser = new StepReferralSourceAnalyser();

	describe("analyseIsolated", () => {
		it("returns no issues for valid target step number", () => {
			const referral = new StepReferralSourceBuilder()
				.id("referral-1")
				.targetStepNumber(5)
				.build();

			const issues = analyser.analyseIsolated(referral, {
				dialect: Dialect.FR,
			});

			expect(issues).toHaveLength(0);
		});

		it("detects empty target step number", () => {
			const referral = new StepReferralSourceBuilder()
				.id("referral-1")
				.targetStepNumber("")
				.build();

			const issues = analyser.analyseIsolated(referral, {
				dialect: Dialect.FR,
			});

			expect(issues).toHaveLength(1);
			expect(issues[0].severity).toBe("error");
			expect(issues[0].code).toBe("STEP_REFERRAL_NUMBER_EMPTY");
		});

		it("allows empty target when allowEmptyContent is true", () => {
			const referral = new StepReferralSourceBuilder()
				.id("referral-1")
				.targetStepNumber("")
				.build();

			const issues = analyser.analyseIsolated(referral, {
				allowEmptyContent: true,
				dialect: Dialect.FR,
			});

			expect(issues).toHaveLength(0);
		});

		it("detects negative target step number", () => {
			const referral = new StepReferralSourceBuilder()
				.id("referral-1")
				.targetStepNumber(-1)
				.build();

			const issues = analyser.analyseIsolated(referral, {
				dialect: Dialect.FR,
			});

			expect(issues).toHaveLength(1);
			expect(issues[0].severity).toBe("error");
			expect(issues[0].code).toBe("STEP_REFERRAL_NUMBER_NOT_POSITIVE_INTEGER");
		});

		it("detects decimal target step number", () => {
			const referral = new StepReferralSourceBuilder()
				.id("referral-1")
				.targetStepNumber(2.5)
				.build();

			const issues = analyser.analyseIsolated(referral, {
				dialect: Dialect.FR,
			});

			expect(issues).toHaveLength(1);
			expect(issues[0].severity).toBe("error");
			expect(issues[0].code).toBe("STEP_REFERRAL_NUMBER_NOT_POSITIVE_INTEGER");
		});

		it("accepts zero as target step number", () => {
			const referral = new StepReferralSourceBuilder()
				.id("referral-1")
				.targetStepNumber(0)
				.build();

			const issues = analyser.analyseIsolated(referral, {
				dialect: Dialect.FR,
			});

			expect(issues).toHaveLength(0);
		});
	});

	describe("analyseInContext", () => {
		it("detects target step does not exist", () => {
			const referral = new StepReferralSourceBuilder()
				.id("referral-1")
				.targetStepNumber(99)
				.build();
			const step1 = new StepBuilder().id("step-1").number(1).initial().build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addStep(step1)
				.addStepReferralSource(referral)
				.build();

			const issues = analyser.analyseInContext(
				referral,
				grafcet,
				analyserEnvironment(),
				Dialect.FR,
				{},
			);

			const notExistIssue = issues.find(
				(i) => i.code === "STEP_REFERRAL_REFERENCED_STEP_NOT_FOUND",
			);
			expect(notExistIssue).toBeDefined();
			expect(notExistIssue?.severity).toBe("error");
		});

		it("accepts a referral fed by an OR convergence", () => {
			const referral = new StepReferralSourceBuilder()
				.id("referral-1")
				.targetStepNumber(1)
				.build();
			const step1 = new StepBuilder().id("step-1").number(1).initial().build();
			const step2 = new StepBuilder().id("step-2").number(2).build();
			const trans1 = new TransitionBuilder()
				.id("t1")
				.expression("VRAI")
				.build();
			const trans2 = new TransitionBuilder()
				.id("t2")
				.expression("VRAI")
				.build();
			const junction = new JunctionOrEndBuilder().id("j1").nBranches(2).build();
			const [b1, b2] = junction.data.branchesOrder;
			const connections = [
				new ConnectionBuilder()
					.id("c1")
					.source("step", "step-1", "source:successor")
					.target("transition", "t1", "target:predecessor")
					.build(),
				new ConnectionBuilder()
					.id("c2")
					.source("step", "step-2", "source:successor")
					.target("transition", "t2", "target:predecessor")
					.build(),
				new ConnectionBuilder()
					.id("c3")
					.source("transition", "t1", "source:successor")
					.target("junction-or-end", "j1", b1)
					.build(),
				new ConnectionBuilder()
					.id("c4")
					.source("transition", "t2", "source:successor")
					.target("junction-or-end", "j1", b2)
					.build(),
				new ConnectionBuilder()
					.id("c5")
					.source("junction-or-end", "j1", "pivot")
					.target("step-referral-source", "referral-1", "target:predecessor")
					.build(),
			];
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addSteps(step1, step2)
				.addTransitions(trans1, trans2)
				.addJunctionOrEnd(junction)
				.addStepReferralSource(referral)
				.addConnections(...connections)
				.build();

			const issues = analyser.analyseInContext(
				referral,
				grafcet,
				analyserEnvironment(),
				Dialect.FR,
				{},
			);

			expect(issues).toHaveLength(0);
		});

		it("accepts when target step exists", () => {
			const referral = new StepReferralSourceBuilder()
				.id("referral-1")
				.targetStepNumber(1)
				.build();
			const step1 = new StepBuilder().id("step-1").number(1).initial().build();
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("VRAI")
				.build();
			const c1 = new ConnectionBuilder()
				.id("c1")
				.source("step", "step-1", "source:successor")
				.target("transition", "trans-1", "target:predecessor")
				.build();
			const c2 = new ConnectionBuilder()
				.id("c2")
				.source("transition", "trans-1", "source:successor")
				.target("step-referral-source", "referral-1", "target:predecessor")
				.build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addStep(step1)
				.addTransition(transition)
				.addStepReferralSource(referral)
				.addConnections(c1, c2)
				.build();

			const issues = analyser.analyseInContext(
				referral,
				grafcet,
				analyserEnvironment(),
				Dialect.FR,
				{},
			);

			const notExistIssues = issues.filter(
				(i) => i.code === "STEP_REFERRAL_REFERENCED_STEP_NOT_FOUND",
			);
			expect(notExistIssues).toHaveLength(0);
		});

		it("detects when referral source has no predecessor", () => {
			const referral = new StepReferralSourceBuilder()
				.id("referral-1")
				.targetStepNumber(2)
				.build();
			const step2 = new StepBuilder().id("step-2").number(2).initial().build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addStep(step2)
				.addStepReferralSource(referral)
				.build();

			const issues = analyser.analyseInContext(
				referral,
				grafcet,
				analyserEnvironment(),
				Dialect.FR,
				{},
			);

			const missing = issues.find(
				(i) => i.code === "STEP_REFERRAL_SOURCE_MISSING_UPSTREAM_CONNECTION",
			);
			expect(missing).toBeDefined();
			expect(missing?.severity).toBe("error");
		});

		it("detects self-referral", () => {
			const referral = new StepReferralSourceBuilder()
				.id("referral-1")
				.targetStepNumber(1)
				.build();
			const step1 = new StepBuilder().id("step-1").number(1).initial().build();
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("VRAI")
				.build();
			const c1 = new ConnectionBuilder()
				.id("c1")
				.source("step", "step-1", "source:successor")
				.target("transition", "trans-1", "target:predecessor")
				.build();
			const c2 = new ConnectionBuilder()
				.id("c2")
				.source("transition", "trans-1", "source:successor")
				.target("step-referral-source", "referral-1", "target:predecessor")
				.build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addStep(step1)
				.addTransition(transition)
				.addStepReferralSource(referral)
				.addConnections(c1, c2)
				.build();

			const issues = analyser.analyseInContext(
				referral,
				grafcet,
				analyserEnvironment(),
				Dialect.FR,
				{},
			);

			const selfRefIssue = issues.find(
				(i) => i.code === "STEP_REFERRAL_SELF_REFERENCE",
			);
			expect(selfRefIssue).toBeDefined();
			expect(selfRefIssue?.severity).toBe("error");
		});
	});
});
