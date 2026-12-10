import ConnectionBuilder from "@/schemas/grafcet/builders/connection.builder";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import JunctionAndEndBuilder from "@/schemas/grafcet/builders/junction-and-end.builder";
import JunctionAndStartBuilder from "@/schemas/grafcet/builders/junction-and-start.builder";
import JunctionOrStartBuilder from "@/schemas/grafcet/builders/junction-or-start.builder";
import StepBuilder from "@/schemas/grafcet/builders/step.builder";
import TransitionBuilder from "@/schemas/grafcet/builders/transition.builder";
import { Dialect } from "@/expression-language/dialect.enum";
import PLCVariable from "@/simulator/core/plc/plc-variable";
import TransitionPreCompiler from "./transition.pre-compiler";

describe("TransitionPreCompiler", () => {
	let variables: PLCVariable[];

	beforeEach(() => {
		variables = [
			new PLCVariable("v1", "E1", "input", "boolean"),
			new PLCVariable("v2", "M1", "memory", "boolean"),
			new PLCVariable("v3", "M2", "memory", "number"),
		];
	});

	describe("preCompile", () => {
		it("compiles a simple boolean expression", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("E1 = VRAI")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.node).toBeDefined();
			expect(result.node.type).toBe("COMPARISON_EXPRESSION");
			expect(result.timers).toEqual([]);
		});

		it("compiles expression with VRAI literal", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("VRAI")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.node.type).toBe("BOOLEAN_LITERAL");
			expect(result.timers).toEqual([]);
		});

		it("compiles expression with FAUX literal", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("FAUX")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.node.type).toBe("BOOLEAN_LITERAL");
			expect(result.timers).toEqual([]);
		});

		it("compiles AND expression", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("E1 = VRAI ET M1 = VRAI")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.node.type).toBe("LOGICAL_EXPRESSION");
			expect(result.timers).toEqual([]);
		});

		it("compiles OR expression", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("E1 = VRAI OU M1 = FAUX")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.node.type).toBe("LOGICAL_EXPRESSION");
			expect(result.timers).toEqual([]);
		});

		it("compiles numeric comparison", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("M2 > 10")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.node.type).toBe("COMPARISON_EXPRESSION");
			expect(result.timers).toEqual([]);
		});

		it("compiles timer expression and creates timer node", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("T1/E1/5s")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.timers).toHaveLength(1);
			expect(result.timers[0].type).toBe("TIMER_BLOCK");
		});

		it("compiles timer with milliseconds", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("T1/E1/500ms")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.timers).toHaveLength(1);
			expect((result.timers[0].presetTime as any).value).toBe(500);
		});

		it("replaces timer declaration with timer node in AST", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("T1/E1/1s")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			// The node should be a TIMER_BLOCK, not a TIMER_STRING_DECLARATION
			expect(result.node.type).toBe("TIMER_BLOCK");
			expect(result.timers).toHaveLength(1);
		});

		it("expose un pureNode où le TimerNode est remplacé par la lecture de sa sortie", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("T1/E1/1s")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.node.type).toBe("TIMER_BLOCK");
			// pureNode ne contient plus de TIMER_BLOCK : c'est une lecture d'identifiant
			expect(result.pureNode.type).toBe("IDENTIFIER");
			expect((result.pureNode as any).value).toBe(
				(result.timers[0].output as any).value,
			);
		});

		it("pureNode est identique au node en l'absence de tempo", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("A ET B")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.pureNode).toBe(result.node);
		});

		it("generates synthetic memo variables for timers", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("T1/E1/2s")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();
			const initialVariablesCount = variables.length;

			TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			// Each timer requires 3 memo variables: lastInput, elapsedTime, output
			expect(variables.length).toBe(initialVariablesCount + 3);
			expect(variables[initialVariablesCount].getName()).toBe(
				"_GeneratedMemo_0",
			);
			expect(variables[initialVariablesCount + 1].getName()).toBe(
				"_GeneratedMemo_1",
			);
			expect(variables[initialVariablesCount + 2].getName()).toBe(
				"_GeneratedMemo_2",
			);
		});

		it("compiles multiple timers in single expression", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("T1/E1/1s ET T2/M1/2s")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.timers).toHaveLength(2);
			expect(result.node.type).toBe("LOGICAL_EXPRESSION");
		});

		it("pairs each timer's elapsed-time variable with its user-typed name", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("T1/E1/1s")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.timerElapsedVariables).toEqual([
				{ label: "T1", variableId: "_GeneratedMemo_1" },
			]);
		});

		it("pairs several timers' elapsed-time variables, in declaration order", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("T1/E1/1s ET T2/M1/2s")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.timerElapsedVariables).toEqual([
				{ label: "T1", variableId: "_GeneratedMemo_1" },
				{ label: "T2", variableId: "_GeneratedMemo_4" },
			]);
		});

		it("compiles a timer written 5s/X1 into a TON timer, like t1/X1/5s", () => {
			const precompile = (expression: string) => {
				const transition = new TransitionBuilder()
					.id("trans-1")
					.expression(expression)
					.build();
				const grafcet = new GrafcetBuilder().addTransition(transition).build();
				return TransitionPreCompiler.preCompile(
					transition,
					grafcet,
					[...variables],
					Dialect.FR,
					{},
				);
			};

			const anonymous = precompile("5s/E1");
			const named = precompile("T1/E1/5s");

			expect(anonymous.node.type).toBe("TIMER_BLOCK");
			expect(anonymous.timers).toHaveLength(1);
			const [timer] = anonymous.timers;
			expect(timer.timerType).toBe("TON");
			expect((timer.input as any).value).toBe("E1");
			expect((timer.presetTime as any).value).toBe(5000);
			expect(anonymous.pureNode.type).toBe("IDENTIFIER");
			const memoNames = (t: typeof timer) =>
				[t.lastInput, t.elapsedTime, t.output].map((n) => (n as any).value);
			expect(memoNames(timer)).toEqual(memoNames(named.timers[0]));
		});

		it("labels the elapsed-time variable of an unnamed timer with its formatted duration", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("1500ms/E1")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.timerElapsedVariables).toEqual([
				{ label: "1.5s", variableId: "_GeneratedMemo_1" },
			]);
		});

		it("gives distinct memos to two unnamed timers of the same duration, labelled in declaration order", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("5s/E1 ET 5s/M1")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.timers).toHaveLength(2);
			expect((result.timers[0].input as any).value).toBe("E1");
			expect((result.timers[1].input as any).value).toBe("M1");
			expect(result.timerElapsedVariables).toEqual([
				{ label: "5s", variableId: "_GeneratedMemo_1" },
				{ label: "5s", variableId: "_GeneratedMemo_4" },
			]);
		});

		it("labels a named and an unnamed timer of the same transition", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("T1/E1/1s ET 2s/M1")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.timerElapsedVariables).toEqual([
				{ label: "T1", variableId: "_GeneratedMemo_1" },
				{ label: "2s", variableId: "_GeneratedMemo_4" },
			]);
		});

		it("avoids name collisions with existing variables", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("T1/E1/1s")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();
			variables.push(
				new PLCVariable("memo1", "_GeneratedMemo_0", "memory", "boolean"),
			);
			const initialCount = variables.length;

			TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			// Should skip _GeneratedMemo_0 and start from _GeneratedMemo_1
			expect(variables.length).toBe(initialCount + 3);
			expect(variables[initialCount].getName()).toBe("_GeneratedMemo_1");
		});

		it("simplifies the AST", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("VRAI ET VRAI")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			// "VRAI ET VRAI" should be simplified to "VRAI"
			expect(result.node.type).toBe("BOOLEAN_LITERAL");
			if (result.node.type === "BOOLEAN_LITERAL") {
				expect(result.node.value).toBe(true);
			}
		});

		it("works with English dialect", () => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression("E1 = TRUE")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(transition).build();

			const result = TransitionPreCompiler.preCompile(
				transition,
				grafcet,
				variables,
				Dialect.EN,
				{},
			);

			expect(result.node).toBeDefined();
			expect(result.node.type).toBe("COMPARISON_EXPRESSION");
		});
	});

	describe("topology", () => {
		it("resolves predecessor and successor steps for a simple step→transition→step chain", () => {
			const step0 = new StepBuilder()
				.id("step-0")
				.number(0)
				.initial(true)
				.build();
			const trans1 = new TransitionBuilder()
				.id("trans-1")
				.expression("VRAI")
				.build();
			const step1 = new StepBuilder().id("step-1").number(1).build();
			const grafcet = new GrafcetBuilder()
				.addStep(step0)
				.addStep(step1)
				.addTransition(trans1)
				.addConnection(
					new ConnectionBuilder()
						.source("step", "step-0", "source:successor")
						.target("transition", "trans-1", "target:predecessor")
						.build(),
				)
				.addConnection(
					new ConnectionBuilder()
						.source("transition", "trans-1", "source:successor")
						.target("step", "step-1", "target:predecessor")
						.build(),
				)
				.build();

			const result = TransitionPreCompiler.preCompile(
				trans1,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.predecessorStepsMnemonics).toEqual(["X0"]);
			expect(result.successorStepsMnemonics).toEqual(["X1"]);
			expect(result.orPriorityExclusionTransitionIds).toEqual([]);
		});

		it("resolves multiple predecessor steps through an AND convergence (junction-and-end)", () => {
			const step0 = new StepBuilder()
				.id("step-0")
				.number(0)
				.initial(true)
				.build();
			const step1 = new StepBuilder().id("step-1").number(1).build();
			const jAndEnd = new JunctionAndEndBuilder().id("jae-1").build();
			const trans1 = new TransitionBuilder()
				.id("trans-1")
				.expression("VRAI")
				.build();
			const step2 = new StepBuilder().id("step-2").number(2).build();
			const grafcet = new GrafcetBuilder()
				.addStep(step0)
				.addStep(step1)
				.addStep(step2)
				.addJunctionAndEnd(jAndEnd)
				.addTransition(trans1)
				.addConnection(
					new ConnectionBuilder()
						.source("step", "step-0", "source:successor")
						.target("junction-and-end", "jae-1", "target")
						.build(),
				)
				.addConnection(
					new ConnectionBuilder()
						.source("step", "step-1", "source:successor")
						.target("junction-and-end", "jae-1", "target")
						.build(),
				)
				.addConnection(
					new ConnectionBuilder()
						.source("junction-and-end", "jae-1", "pivot")
						.target("transition", "trans-1", "target:predecessor")
						.build(),
				)
				.addConnection(
					new ConnectionBuilder()
						.source("transition", "trans-1", "source:successor")
						.target("step", "step-2", "target:predecessor")
						.build(),
				)
				.build();

			const result = TransitionPreCompiler.preCompile(
				trans1,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.predecessorStepsMnemonics).toHaveLength(2);
			expect(result.predecessorStepsMnemonics).toContain("X0");
			expect(result.predecessorStepsMnemonics).toContain("X1");
			expect(result.successorStepsMnemonics).toEqual(["X2"]);
			expect(result.orPriorityExclusionTransitionIds).toEqual([]);
		});

		it("resolves multiple successor steps through an AND divergence (junction-and-start)", () => {
			const step0 = new StepBuilder()
				.id("step-0")
				.number(0)
				.initial(true)
				.build();
			const trans1 = new TransitionBuilder()
				.id("trans-1")
				.expression("VRAI")
				.build();
			const jAndStart = new JunctionAndStartBuilder()
				.id("jas-1")
				.nBranches(2)
				.build();
			const step1 = new StepBuilder().id("step-1").number(1).build();
			const step2 = new StepBuilder().id("step-2").number(2).build();
			const [branch0Id, branch1Id] = jAndStart.data.branchesOrder;
			const grafcet = new GrafcetBuilder()
				.addStep(step0)
				.addStep(step1)
				.addStep(step2)
				.addJunctionAndStart(jAndStart)
				.addTransition(trans1)
				.addConnection(
					new ConnectionBuilder()
						.source("step", "step-0", "source:successor")
						.target("transition", "trans-1", "target:predecessor")
						.build(),
				)
				.addConnection(
					new ConnectionBuilder()
						.source("transition", "trans-1", "source:successor")
						.target("junction-and-start", "jas-1", "pivot")
						.build(),
				)
				.addConnection(
					new ConnectionBuilder()
						.source("junction-and-start", "jas-1", branch0Id)
						.target("step", "step-1", "target:predecessor")
						.build(),
				)
				.addConnection(
					new ConnectionBuilder()
						.source("junction-and-start", "jas-1", branch1Id)
						.target("step", "step-2", "target:predecessor")
						.build(),
				)
				.build();

			const result = TransitionPreCompiler.preCompile(
				trans1,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.predecessorStepsMnemonics).toEqual(["X0"]);
			expect(result.successorStepsMnemonics).toHaveLength(2);
			expect(result.successorStepsMnemonics).toContain("X1");
			expect(result.successorStepsMnemonics).toContain("X2");
			expect(result.orPriorityExclusionTransitionIds).toEqual([]);
		});

		it("computes orPriorityExclusionTransitionIds: first branch has none, second branch excludes first", () => {
			const step0 = new StepBuilder()
				.id("step-0")
				.number(0)
				.initial(true)
				.build();
			const jOrStart = new JunctionOrStartBuilder()
				.id("jos-1")
				.nBranches(2)
				.build();
			const trans1 = new TransitionBuilder()
				.id("trans-1")
				.expression("VRAI")
				.build();
			const trans2 = new TransitionBuilder()
				.id("trans-2")
				.expression("VRAI")
				.build();
			const step1 = new StepBuilder().id("step-1").number(1).build();
			const step2 = new StepBuilder().id("step-2").number(2).build();
			const [branch0Id, branch1Id] = jOrStart.data.branchesOrder;
			const grafcet = new GrafcetBuilder()
				.addStep(step0)
				.addStep(step1)
				.addStep(step2)
				.addJunctionOrStart(jOrStart)
				.addTransition(trans1)
				.addTransition(trans2)
				.addConnection(
					new ConnectionBuilder()
						.source("step", "step-0", "source:successor")
						.target("junction-or-start", "jos-1", "pivot")
						.build(),
				)
				.addConnection(
					new ConnectionBuilder()
						.source("junction-or-start", "jos-1", branch0Id)
						.target("transition", "trans-1", "target:predecessor")
						.build(),
				)
				.addConnection(
					new ConnectionBuilder()
						.source("junction-or-start", "jos-1", branch1Id)
						.target("transition", "trans-2", "target:predecessor")
						.build(),
				)
				.addConnection(
					new ConnectionBuilder()
						.source("transition", "trans-1", "source:successor")
						.target("step", "step-1", "target:predecessor")
						.build(),
				)
				.addConnection(
					new ConnectionBuilder()
						.source("transition", "trans-2", "source:successor")
						.target("step", "step-2", "target:predecessor")
						.build(),
				)
				.build();

			const result1 = TransitionPreCompiler.preCompile(
				trans1,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);
			const result2 = TransitionPreCompiler.preCompile(
				trans2,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			// First branch: no exclusions
			expect(result1.orPriorityExclusionTransitionIds).toEqual([]);
			// Second branch: must exclude first branch transition
			expect(result2.orPriorityExclusionTransitionIds).toEqual(["trans-1"]);
		});

		it("has empty predecessorStepsIds and successorStepsIds when transition is not connected", () => {
			const trans1 = new TransitionBuilder()
				.id("trans-1")
				.expression("VRAI")
				.build();
			const grafcet = new GrafcetBuilder().addTransition(trans1).build();

			const result = TransitionPreCompiler.preCompile(
				trans1,
				grafcet,
				variables,
				Dialect.FR,
				{},
			);

			expect(result.predecessorStepsMnemonics).toEqual([]);
			expect(result.successorStepsMnemonics).toEqual([]);
			expect(result.orPriorityExclusionTransitionIds).toEqual([]);
		});
	});

	describe("edges", () => {
		const preCompile = (expression: string) => {
			const transition = new TransitionBuilder()
				.id("trans-1")
				.expression(expression)
				.build();
			return TransitionPreCompiler.preCompile(
				transition,
				new GrafcetBuilder().addTransition(transition).build(),
				variables,
				Dialect.FR,
				{},
			);
		};
		const read = (value: string) => ({ type: "IDENTIFIER", value });
		const not = (expr: object) => ({
			type: "UNARY_EXPRESSION",
			operator: "NOT",
			expr,
		});
		const and = (left: object, right: object) => ({
			type: "LOGICAL_EXPRESSION",
			operator: "AND",
			left,
			right,
		});
		const assign = (target: string, right: object) => ({
			type: "ASSIGN_STATEMENT",
			left: read(target),
			right,
		});
		const memos = () => variables.slice(3).map((v) => v.getName());

		it("has no edge assignment without an edge", () => {
			expect(preCompile("E1").edges).toEqual([]);
		});

		it("rewrites a rising edge into a pulse and a memory", () => {
			const result = preCompile("↑E1");
			const [pulse, memory] = memos();

			expect(result.edges).toMatchObject([
				assign(
					pulse,
					and(and(read("E1"), not(read(memory))), not(read("_SYS_FIRST_SCAN"))),
				),
				assign(memory, read("E1")),
			]);
			expect(result.node).toMatchObject(read(pulse));
			expect(result.pureNode).toMatchObject(read(pulse));
		});

		it("mirrors the condition for a falling edge", () => {
			const result = preCompile("↓E1");
			const [pulse, memory] = memos();

			expect(result.edges).toMatchObject([
				assign(
					pulse,
					and(and(not(read("E1")), read(memory)), not(read("_SYS_FIRST_SCAN"))),
				),
				assign(memory, read("E1")),
			]);
		});

		it("gives each occurrence its own pair of internal boolean variables", () => {
			const result = preCompile("↑E1 ET M1 OU ↑E1");
			const names = memos();

			expect(new Set(names).size).toBe(4);
			expect(
				variables
					.slice(3)
					.every((v) => v.isInternal() && v.getType() === "boolean"),
			).toBe(true);
			expect(result.edges).toHaveLength(4);
			expect(result.pureNode).toMatchObject({
				operator: "OR",
				left: { left: read(names[0]), right: read("M1") },
				right: read(names[2]),
			});
		});

		it("reads a timer of the operand through its output", () => {
			const result = preCompile("↑(5s/E1)");
			const timerOutput = (result.timers[0].output as { value: string }).value;

			expect(result.edges[1]).toMatchObject({ right: read(timerOutput) });
			expect(JSON.stringify(result.edges)).not.toContain("TIMER_BLOCK");
			expect(result.node.type).toBe("IDENTIFIER");
		});

		it("keeps the timer of the rest of the expression in node only", () => {
			const result = preCompile("↑M1 ET 5s/E1");

			expect(result.node).toMatchObject({ right: { type: "TIMER_BLOCK" } });
			expect(result.pureNode).toMatchObject({
				left: { type: "IDENTIFIER" },
				right: result.timers[0].output,
			});
		});

		it("simplifies the operand and drops an edge that cannot matter", () => {
			expect(preCompile("↑(E1 ET VRAI)").edges[1]).toMatchObject({
				right: read("E1"),
			});
			expect(preCompile("↑E1 ET FAUX").edges).toEqual([]);
		});
	});
});
