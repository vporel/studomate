import ConnectionBuilder from "@/schemas/grafcet/builders/connection.builder";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import JunctionAndEndBuilder from "@/schemas/grafcet/builders/junction-and-end.builder";
import JunctionAndStartBuilder from "@/schemas/grafcet/builders/junction-and-start.builder";
import StepReferralSourceBuilder from "@/schemas/grafcet/builders/step-referral-source.builder";
import StepReferralTargetBuilder from "@/schemas/grafcet/builders/step-referral-target.builder";
import StepBuilder from "@/schemas/grafcet/builders/step.builder";
import TransitionBuilder from "@/schemas/grafcet/builders/transition.builder";
import { ElementType } from "@/schemas/grafcet/element.schema";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import { GrafcetFactory } from "@tests/utils/grafcet-factory";
import PlcScenario from "@tests/utils/plc-scenario";
import { ProjectFactory } from "@tests/utils/project-factory";
import { VariableFactory } from "@tests/utils/variable-factory";

type Link = [ElementType, string, string, ElementType, string, string];

function connect(builder: GrafcetBuilder, links: Link[]) {
	links.forEach(([sType, sId, sHandle, tType, tId, tHandle], i) =>
		builder.addConnection(
			new ConnectionBuilder()
				.id(`c${i}`)
				.source(sType, sId, sHandle)
				.target(tType, tId, tHandle)
				.build(),
		),
	);
	return builder.build();
}

/**
 * Builds a grafcet from `[from, receptivity, to]` transitions. A string destination is a source
 * referral named after the step number it designates (`"to0"`).
 */
function sequences(
	initials: number[],
	transitions: [number, string, number | `to${number}`][],
): Grafcet {
	const builder = new GrafcetBuilder().id("g").name("G");
	const numbers = new Set<number>(initials);
	transitions.forEach(([from, , to]) => {
		numbers.add(from);
		if (typeof to === "number") numbers.add(to);
	});
	numbers.forEach((n) =>
		builder.addStep(
			new StepBuilder()
				.id(`s${n}`)
				.number(n)
				.initial(initials.includes(n))
				.build(),
		),
	);
	const links: Link[] = [];
	transitions.forEach(([from, receptivity, to], i) => {
		builder.addTransition(
			new TransitionBuilder().id(`t${i}`).expression(receptivity).build(),
		);
		const targetType: ElementType =
			typeof to === "number" ? "step" : "step-referral-source";
		const targetId = typeof to === "number" ? `s${to}` : `r${i}`;
		if (typeof to !== "number")
			builder.addStepReferralSource(
				new StepReferralSourceBuilder()
					.id(targetId)
					.targetStepNumber(Number(to.slice(2)))
					.build(),
			);
		links.push(
			[
				"step",
				`s${from}`,
				"source:successor",
				"transition",
				`t${i}`,
				"target:predecessor",
			],
			[
				"transition",
				`t${i}`,
				"source:successor",
				targetType,
				targetId,
				"target:predecessor",
			],
		);
	});
	// A step only reached through referrals needs a target referral as predecessor.
	const linkedSteps = new Set(transitions.map(([, , to]) => to));
	transitions.forEach(([from, , to]) => {
		if (typeof to === "number") return;
		const number = Number(to.slice(2));
		if (linkedSteps.has(number) || initials.includes(number)) return;
		linkedSteps.add(number);
		builder.addStepReferralTarget(
			new StepReferralTargetBuilder()
				.id(`from${number}`)
				.sourceStepNumber(from)
				.build(),
		);
		links.push([
			"step-referral-target",
			`from${number}`,
			"source:successor",
			"step",
			`s${number}`,
			"target:predecessor",
		]);
	});
	return connect(builder, links);
}

/** 0 ─[a]→ 1 and 10 ─[b]→ 11, both converging (AND) on a transition back to 0 and 10. */
function parallelism(): Grafcet {
	const builder = new GrafcetBuilder().id("g").name("G");
	[0, 1, 10, 11].forEach((n) =>
		builder.addStep(
			new StepBuilder()
				.id(`s${n}`)
				.number(n)
				.initial(n === 0 || n === 10)
				.build(),
		),
	);
	[
		["ta", "a"],
		["tb", "b"],
		["tc", "c"],
	].forEach(([id, expression]) =>
		builder.addTransition(
			new TransitionBuilder().id(id).expression(expression).build(),
		),
	);
	const start = new JunctionAndStartBuilder().id("start").nBranches(2).build();
	const end = new JunctionAndEndBuilder().id("end").nBranches(2).build();
	builder.addJunctionAndStart(start).addJunctionAndEnd(end);
	const [startA, startB] = start.data.branchesOrder;
	const [endA, endB] = end.data.branchesOrder;
	const successor = "source:successor";
	const predecessor = "target:predecessor";
	return connect(builder, [
		["step", "s0", successor, "transition", "ta", predecessor],
		["transition", "ta", successor, "step", "s1", predecessor],
		["step", "s10", successor, "transition", "tb", predecessor],
		["transition", "tb", successor, "step", "s11", predecessor],
		["step", "s1", successor, "junction-and-end", "end", endA],
		["step", "s11", successor, "junction-and-end", "end", endB],
		["junction-and-end", "end", "pivot", "transition", "tc", predecessor],
		["transition", "tc", successor, "junction-and-start", "start", "pivot"],
		["junction-and-start", "start", startA, "step", "s0", predecessor],
		["junction-and-start", "start", startB, "step", "s10", predecessor],
	]);
}

/** Two independent cycles: 0 ⇄ 1 driven by `a`, 10 ⇄ 11 driven by `b`. */
const independentCycles = () =>
	sequences(
		[0, 10],
		[
			[0, "a", 1],
			[1, "NON a", 0],
			[10, "b", 11],
			[11, "NON b", 10],
		],
	);

describe("Several initial steps in a grafcet", () => {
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
	async function run(...grafcets: Grafcet[]) {
		const project = ProjectFactory.create(
			["a", "b", "c"].map((name) => VariableFactory.createLogicInput(name)),
			grafcets,
		);
		const scenario = new PlcScenario(project);
		scenarios.push(scenario);
		await scenario.cycles(2);
		const active = (...numbers: number[]) =>
			numbers.filter((n) => scenario.get(`X${n}`) === true);
		const stepId = (n: number) =>
			scenario.plc
				.getVariablesSnapshot()
				.find((v) => v.getName() === `X${n}`)!
				.getId();
		return { scenario, active, stepId };
	}

	async function change(
		scenario: PlcScenario,
		values: Record<string, boolean>,
		cycles = 2,
	) {
		Object.entries(values).forEach(([name, value]) =>
			scenario.set(name, value),
		);
		await scenario.cycles(cycles);
	}

	it("activates both initial steps of a parallelism", async () => {
		const { scenario, active } = await run(parallelism());
		expect(active(0, 1, 10, 11)).toEqual([0, 10]);

		await change(scenario, { a: true, b: true });
		expect(active(0, 1, 10, 11)).toEqual([1, 11]);

		await change(scenario, { a: false, b: false, c: true });
		expect(active(0, 1, 10, 11)).toEqual([0, 10]);
	});

	it("does not reactivate an initial step while another one of its network is alone active", async () => {
		const { scenario, active } = await run(
			sequences(
				[0, 10],
				[
					[0, "a", 1],
					[1, "NON a", 0],
					[10, "b", "to0"],
				],
			),
		);
		expect(active(0, 1, 10)).toEqual([0, 10]);

		await change(scenario, { b: true }, 4);

		expect(active(0, 1, 10)).toEqual([0]);
	});

	it("lets two independent sequences evolve on their own", async () => {
		const { scenario, active } = await run(independentCycles());
		expect(active(0, 1, 10, 11)).toEqual([0, 10]);

		await change(scenario, { a: true });
		expect(active(0, 1, 10, 11)).toEqual([1, 10]);

		await change(scenario, { a: false, b: true });
		expect(active(0, 1, 10, 11)).toEqual([0, 11]);
	});

	it("rearms an emptied sequence while the other one goes on", async () => {
		const { scenario, active, stepId } = await run(independentCycles());
		await change(scenario, { b: true });
		expect(active(0, 1, 10, 11)).toEqual([0, 11]);

		scenario.set("b", false);
		scenario.plc.forceVariable(stepId(11), false);
		await change(scenario, { a: true });
		scenario.plc.releaseVariable(stepId(11));
		await scenario.cycles(2);

		expect(active(0, 1, 10, 11)).toEqual([1, 10]);
	});

	it("does not rearm the first column of a grafcet split by referrals", async () => {
		const { scenario, active } = await run(
			sequences(
				[0],
				[
					[0, "a", 1],
					[1, "NON a", "to2"],
					[2, "b", "to0"],
				],
			),
		);
		await change(scenario, { a: true });
		await change(scenario, { a: false }, 5);

		expect(active(0, 1, 2)).toEqual([2]);
	});

	it("reactivates every initial step of an emptied grafcet", async () => {
		const { scenario, active, stepId } = await run(independentCycles());
		await change(scenario, { a: true, b: true });
		scenario.set("a", false);
		scenario.set("b", false);
		const ids = [0, 1, 10, 11].map(stepId);

		ids.forEach((id) => scenario.plc.forceVariable(id, false));
		await scenario.cycles(2);
		ids.forEach((id) => scenario.plc.releaseVariable(id));
		await scenario.cycles(2);

		expect(active(0, 1, 10, 11)).toEqual([0, 10]);
	});

	it("gives the rising edge of every initial step", async () => {
		const { scenario, active } = await run(
			parallelism(),
			GrafcetFactory.createSimpleCycle("o0", "↑X0", "FAUX", 20),
			GrafcetFactory.createSimpleCycle("o10", "↑X10", "FAUX", 30),
		);
		await scenario.cycles(2);

		expect(active(21, 31)).toEqual([21, 31]);
	});
});
