import { Dialect } from "@/expression-language/dialect.enum";
import ConnectionBuilder from "@/schemas/grafcet/builders/connection.builder";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import JunctionAndEndBuilder from "@/schemas/grafcet/builders/junction-and-end.builder";
import JunctionAndStartBuilder from "@/schemas/grafcet/builders/junction-and-start.builder";
import StepBuilder from "@/schemas/grafcet/builders/step.builder";
import StepReferralSourceBuilder from "@/schemas/grafcet/builders/step-referral-source.builder";
import StepReferralTargetBuilder from "@/schemas/grafcet/builders/step-referral-target.builder";
import TransitionBuilder from "@/schemas/grafcet/builders/transition.builder";
import type { ElementType } from "@/schemas/grafcet/element.schema";
import ConnectionsValidator from "@/schemas/grafcet/validators/connections.validator";
import {
	compilePipelineDetailed,
	compileToPLC,
	getVariableValue,
} from "@tests/utils/test-helpers";
import { ProjectFactory } from "@tests/utils/project-factory";
import { VariableFactory } from "@tests/utils/variable-factory";

/**
 * step0 ─[A]→ step2 ┐
 * step1 ─[A]→ step3 ┘ AND convergence ─[B]→ step4 ─[C]→ AND divergence → renvois vers 0 et 1
 */
function createGrafcet(referralSourceNumber = 4) {
	const steps = [0, 1, 2, 3, 4].map((n) => {
		const builder = new StepBuilder().id(`s${n}`).number(n);
		return n < 2 ? builder.initial().build() : builder.build();
	});
	const transitions = [
		["t1", "A"],
		["t2", "A"],
		["t3", "B"],
		["t4", "C"],
	].map(([id, expression]) =>
		new TransitionBuilder().id(id).expression(expression).build(),
	);
	const jEnd = new JunctionAndEndBuilder().id("jend").nBranches(2).build();
	const jStart = new JunctionAndStartBuilder()
		.id("jstart")
		.nBranches(2)
		.build();
	const [endB1, endB2] = jEnd.data.branchesOrder;
	const [startB1, startB2] = jStart.data.branchesOrder;
	const tenants = [0, 1].map((n) =>
		new StepReferralSourceBuilder()
			.id(`tenant${n}`)
			.targetStepNumber(n)
			.build(),
	);
	const aboutissants = [0, 1].map((n) =>
		new StepReferralTargetBuilder()
			.id(`about${n}`)
			.sourceStepNumber(referralSourceNumber)
			.build(),
	);

	let nConnections = 0;
	const link = (
		[sType, sId, sHandle]: [ElementType, string, string?],
		[tType, tId, tHandle]: [ElementType, string, string?],
	) =>
		new ConnectionBuilder()
			.id(`c${nConnections++}`)
			.source(sType, sId, sHandle ?? "source:successor")
			.target(tType, tId, tHandle ?? "target:predecessor")
			.build();

	return new GrafcetBuilder()
		.id("g")
		.name("AND divergence referrals")
		.addSteps(...steps)
		.addTransitions(...transitions)
		.addJunctionAndEnd(jEnd)
		.addJunctionAndStart(jStart)
		.addStepReferralsSources(...tenants)
		.addStepReferralsTargets(...aboutissants)
		.addConnections(
			link(["step-referral-target", "about0"], ["step", "s0"]),
			link(["step-referral-target", "about1"], ["step", "s1"]),
			link(["step", "s0"], ["transition", "t1"]),
			link(["step", "s1"], ["transition", "t2"]),
			link(["transition", "t1"], ["step", "s2"]),
			link(["transition", "t2"], ["step", "s3"]),
			link(["step", "s2"], ["junction-and-end", "jend", endB1]),
			link(["step", "s3"], ["junction-and-end", "jend", endB2]),
			link(["junction-and-end", "jend", "pivot"], ["transition", "t3"]),
			link(["transition", "t3"], ["step", "s4"]),
			link(["step", "s4"], ["transition", "t4"]),
			link(["transition", "t4"], ["junction-and-start", "jstart", "pivot"]),
			link(
				["junction-and-start", "jstart", startB1],
				["step-referral-source", "tenant0"],
			),
			link(
				["junction-and-start", "jstart", startB2],
				["step-referral-source", "tenant1"],
			),
		)
		.build();
}

describe("AND divergence toward step referrals", () => {
	beforeEach(() => {
		jest.useFakeTimers();
		VariableFactory.reset();
		ProjectFactory.reset();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	const createProject = (grafcet = createGrafcet()) =>
		ProjectFactory.create(
			["A", "B", "C"].map((name) => VariableFactory.createLogicInput(name)),
			[grafcet],
			"AND divergence referrals",
		);

	it("accepts the link from a divergence branch to a referral", () => {
		const grafcet = createGrafcet();
		const branch = grafcet.junctionsAndStarts.jstart.data.branchesOrder[0];

		expect(
			ConnectionsValidator.validateNewConnection(
				{
					sourceId: "jstart",
					sourceHandle: branch,
					targetId: "tenant0",
					targetHandle: "target:predecessor",
				},
				grafcet,
			),
		).toBe(true);
	});

	it("analyses and compiles without error", () => {
		const pipeline = compilePipelineDetailed(createProject());

		expect(pipeline.analysis.issues).toEqual([]);
		expect(pipeline.preCompilation.errors).toEqual([]);
		expect(pipeline.compilation.errors).toEqual([]);
		expect(pipeline.compilation.result).toBeDefined();
	});

	it("reports a referral announcing another source step than the one before the divergence", () => {
		const pipeline = compilePipelineDetailed(createProject(createGrafcet(2)));

		expect(pipeline.analysis.issues.map((i) => i.code)).toEqual([
			"STEP_REFERRAL_SOURCE_MISMATCH",
			"STEP_REFERRAL_SOURCE_MISMATCH",
		]);
	});

	it("activates both referred steps when the divergence fires", async () => {
		let cycleError: Error | null = null;
		const plc = compileToPLC(createProject(), 10, Dialect.FR, {
			onCycleError: (e) => {
				cycleError = e;
			},
		})!;
		const activeSteps = () =>
			[0, 1, 2, 3, 4].filter((n) => getVariableValue(plc, `X${n}`) === true);

		plc.setPhysicalInputValueByName("A", true);
		plc.setPhysicalInputValueByName("B", true);
		plc.start();
		await jest.advanceTimersByTimeAsync(200);
		expect(activeSteps()).toEqual([4]);

		plc.setPhysicalInputValueByName("A", false);
		plc.setPhysicalInputValueByName("C", true);
		await jest.advanceTimersByTimeAsync(200);
		plc.stop();
		if (cycleError) throw cycleError;
		expect(activeSteps()).toEqual([0, 1]);
	});
});
