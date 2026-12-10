import { PreCompiledGrafcet } from "@/project-pre-compiler/pre-compilers/grafcet/grafcet.pre-compiler";
import withFiredVariables from "@tests/utils/fired-variables";
import IdentifiersBuilder from "@/expression-language/ast/builders/identifiers.builder";
import LiteralsBuilder from "@/expression-language/ast/builders/literals.builder";
import { AssignStatementNode } from "@/expression-language/ast/nodes/statements";
import FinderVisitor from "@/expression-language/ast/visitors/finder.visitor";
import GrafcetCompiler from "./grafcet.compiler";

describe("GrafcetCompiler", () => {
	describe("compile", () => {
		it("compiles a simple grafcet with 2 steps and 1 transition", () => {
			const step0Node = IdentifiersBuilder.buildIdentifierNode("X0");
			const step1Node = IdentifiersBuilder.buildIdentifierNode("X1");
			const transitionNode = LiteralsBuilder.buildBooleanNode(true);

			const preCompiledGrafcet = withFiredVariables({
				type: "grafcet",
				transitionObservations: new Map(),
				steps: new Map([
					["step-0", { node: step0Node, initial: true }],
					["step-1", { node: step1Node, initial: false }],
				]),
				stepsMemos: new Map([
					[
						"step-0",
						{
							variable: {} as any,
							node: IdentifiersBuilder.buildIdentifierNode("_memo_0"),
						},
					],
					[
						"step-1",
						{
							variable: {} as any,
							node: IdentifiersBuilder.buildIdentifierNode("_memo_1"),
						},
					],
				]),
				transitions: new Map([
					[
						"trans-1",
						{
							node: transitionNode,
							pureNode: transitionNode,
							timers: [],
							edges: [],
							timerElapsedVariables: [],
							predecessorStepsMnemonics: ["X0"],
							successorStepsMnemonics: ["X1"],
							orPriorityExclusionTransitionIds: [],
						},
					],
				]),
				actions: new Map(),
			});

			const result = GrafcetCompiler.compile(preCompiledGrafcet);

			expect(result).toBeDefined();
			expect(result.nodes).toBeDefined();
			expect(result.timers).toEqual([]);
			expect(result.nodes.length).toBeGreaterThan(0);
		});

		it("garde l'activation de l'étape initiale hors des nodes (X0 := TRUE)", () => {
			const step0Node = IdentifiersBuilder.buildIdentifierNode("X0");
			const step1Node = IdentifiersBuilder.buildIdentifierNode("X1");

			const preCompiledGrafcet = withFiredVariables({
				type: "grafcet",
				transitionObservations: new Map(),
				steps: new Map([
					["step-0", { node: step0Node, initial: true }],
					["step-1", { node: step1Node, initial: false }],
				]),
				stepsMemos: new Map([
					[
						"step-0",
						{
							variable: {} as any,
							node: IdentifiersBuilder.buildIdentifierNode("_memo_0"),
						},
					],
					[
						"step-1",
						{
							variable: {} as any,
							node: IdentifiersBuilder.buildIdentifierNode("_memo_1"),
						},
					],
				]),
				transitions: new Map([
					[
						"trans-1",
						{
							node: LiteralsBuilder.buildBooleanNode(true),
							pureNode: LiteralsBuilder.buildBooleanNode(true),
							timers: [],
							edges: [],
							timerElapsedVariables: [],
							predecessorStepsMnemonics: ["X0"],
							successorStepsMnemonics: ["X1"],
							orPriorityExclusionTransitionIds: [],
						},
					],
				]),
				actions: new Map(),
			});

			const result = GrafcetCompiler.compile(preCompiledGrafcet);

			// La désactivation de X0 par le franchissement de trans-1 reste dans `nodes` — seule
			// l'activation initiale (X0 := TRUE), portée par `buildInitializationNodes`, en est absente.
			const nodesAssigns = result.nodes.flatMap((n) =>
				new FinderVisitor<AssignStatementNode>("ASSIGN_STATEMENT").visit(n),
			);
			expect(
				nodesAssigns.some(
					(n) =>
						(n.left as any).value === "X0" && (n.right as any).value === true,
				),
			).toBe(false);
		});

		it("does not memorize step values in nodes anymore (moved to a separate routine by ProjectCompiler)", () => {
			const step0Node = IdentifiersBuilder.buildIdentifierNode("X0");
			const step1Node = IdentifiersBuilder.buildIdentifierNode("X1");

			const preCompiledGrafcet = withFiredVariables({
				type: "grafcet",
				transitionObservations: new Map(),
				steps: new Map([
					["step-0", { node: step0Node, initial: true }],
					["step-1", { node: step1Node, initial: false }],
				]),
				stepsMemos: new Map([
					[
						"step-0",
						{
							variable: {} as any,
							node: IdentifiersBuilder.buildIdentifierNode("_memo_0"),
						},
					],
					[
						"step-1",
						{
							variable: {} as any,
							node: IdentifiersBuilder.buildIdentifierNode("_memo_1"),
						},
					],
				]),
				transitions: new Map([
					[
						"trans-1",
						{
							node: LiteralsBuilder.buildBooleanNode(true),
							pureNode: LiteralsBuilder.buildBooleanNode(true),
							timers: [],
							edges: [],
							timerElapsedVariables: [],
							predecessorStepsMnemonics: ["X0"],
							successorStepsMnemonics: ["X1"],
							orPriorityExclusionTransitionIds: [],
						},
					],
				]),
				actions: new Map(),
			});

			const result = GrafcetCompiler.compile(preCompiledGrafcet);

			const assignsToMemo = result.nodes
				.flatMap((n) =>
					new FinderVisitor<AssignStatementNode>("ASSIGN_STATEMENT").visit(n),
				)
				.filter((n) => (n.left as any).value?.startsWith("_memo_"));
			expect(assignsToMemo).toEqual([]);
		});

		it("includes timers from transitions", () => {
			const timer1 = { type: "TIMER_BLOCK", timerType: "TON" } as any;

			const preCompiledGrafcet = withFiredVariables({
				type: "grafcet",
				transitionObservations: new Map(),
				steps: new Map([
					[
						"step-0",
						{
							node: IdentifiersBuilder.buildIdentifierNode("X0"),
							initial: true,
						},
					],
					[
						"step-1",
						{
							node: IdentifiersBuilder.buildIdentifierNode("X1"),
							initial: false,
						},
					],
				]),
				stepsMemos: new Map([
					[
						"step-0",
						{
							variable: {} as any,
							node: IdentifiersBuilder.buildIdentifierNode("_memo_0"),
						},
					],
					[
						"step-1",
						{
							variable: {} as any,
							node: IdentifiersBuilder.buildIdentifierNode("_memo_1"),
						},
					],
				]),
				transitions: new Map([
					[
						"trans-1",
						{
							node: LiteralsBuilder.buildBooleanNode(true),
							pureNode: LiteralsBuilder.buildBooleanNode(true),
							timers: [timer1],
							edges: [],
							timerElapsedVariables: [],
							predecessorStepsMnemonics: ["X0"],
							successorStepsMnemonics: ["X1"],
							orPriorityExclusionTransitionIds: [],
						},
					],
				]),
				actions: new Map(),
			});

			const result = GrafcetCompiler.compile(preCompiledGrafcet);

			expect(result.timers).toHaveLength(1);
			expect(result.timers[0]).toBe(timer1);
			// La tempo brute est évaluée une seule fois par cycle, en tête de routine,
			// avant toute logique de transition.
			expect(result.nodes[0]).toBe(timer1);
		});

		it("places the timers, the edges, then the fired assignments, all deactivations and all activations, before the actions", () => {
			const timer1 = { type: "TIMER_BLOCK", timerType: "TON" } as any;
			const memo = (name: string) => ({
				variable: {} as any,
				node: IdentifiersBuilder.buildIdentifierNode(name),
			});
			const transition = (
				pred: string,
				succ: string,
				timers: any[] = [],
				edges: any[] = [],
			) => ({
				node: LiteralsBuilder.buildBooleanNode(true),
				pureNode: LiteralsBuilder.buildBooleanNode(true),
				timers,
				edges,
				timerElapsedVariables: [],
				predecessorStepsMnemonics: [pred],
				successorStepsMnemonics: [succ],
				orPriorityExclusionTransitionIds: [],
			});
			const edge1 = { type: "ASSIGN_STATEMENT", id: "edge-1" } as any;
			const edge2 = { type: "ASSIGN_STATEMENT", id: "edge-2" } as any;
			const preCompiledGrafcet = withFiredVariables({
				type: "grafcet",
				transitionObservations: new Map(),
				steps: new Map(
					["X0", "X1", "X2"].map((n, i) => [
						`step-${i}`,
						{
							node: IdentifiersBuilder.buildIdentifierNode(n),
							initial: i === 0,
						},
					]),
				),
				stepsMemos: new Map(
					["_m0", "_m1", "_m2"].map((n, i) => [`step-${i}`, memo(n)]),
				),
				transitions: new Map([
					["t-1", transition("X0", "X1", [], [edge1])],
					["t-2", transition("X1", "X2", [timer1], [edge2])],
				]),
				actions: new Map(),
			});

			const { nodes } = GrafcetCompiler.compile(preCompiledGrafcet);

			expect(nodes).toHaveLength(9);
			//Every timer runs before any edge, whatever the transition each belongs to
			expect(nodes.slice(0, 3)).toEqual([timer1, edge1, edge2]);
			expect(nodes.slice(3, 5).map((n: any) => [n.type, n.left.value])).toEqual(
				[
					["ASSIGN_STATEMENT", "_fired_t-1"],
					["ASSIGN_STATEMENT", "_fired_t-2"],
				],
			);
			const guarded = nodes.slice(5).map((n) => {
				const assign = (n as any).trueBranch[0];
				return [
					(n as any).condition.value,
					assign.left.value,
					assign.right.value,
				];
			});
			expect(guarded).toEqual([
				["_fired_t-1", "X0", false],
				["_fired_t-2", "X1", false],
				["_fired_t-1", "X1", true],
				["_fired_t-2", "X2", true],
			]);
		});
	});

	describe("buildInitializationNodes", () => {
		type Steps = [string, { node: any; initial: boolean }][];

		function stepEntry(number: number, initial: boolean): Steps[number] {
			return [
				`step-${number}`,
				{
					node: IdentifiersBuilder.buildIdentifierNode(`X${number}`),
					initial,
				},
			];
		}

		/** One network per list of step numbers, or a single network holding every step. */
		function grafcetWith(
			steps: Steps,
			networks: number[][] = [steps.map(([id]) => Number(id.slice(5)))],
		): PreCompiledGrafcet {
			const stepsMap = new Map(steps);
			return {
				type: "grafcet",
				transitionObservations: new Map(),
				steps: stepsMap,
				macroSteps: new Map(),
				macroExpansion: null,
				initializationNetworks: networks.flatMap((numbers) => {
					const stepIds = numbers.map((n) => `step-${n}`);
					const initialStepIds = stepIds.filter(
						(id) => stepsMap.get(id)!.initial,
					);
					return initialStepIds.length > 0
						? [{ stepIds, initialStepIds, macroActivityNodes: [] }]
						: [];
				}),
				stepsMemos: new Map(),
				transitions: new Map(),
				actions: new Map(),
				firedVariables: new Map(),
			};
		}

		/** The guard and the activated steps of an initialization instruction. */
		function describeInitialization(node: any) {
			const negated = new FinderVisitor<any>("IDENTIFIER").visit(
				node.condition,
			);
			return {
				guard: negated.map((n) => n.value),
				activated: node.trueBranch.map((n: any) => [
					n.left.value,
					n.right.value,
				]),
			};
		}

		it("émet l'activation de l'étape initiale (X0 := TRUE) sous garde « aucune autre étape active »", () => {
			const nodes = GrafcetCompiler.buildInitializationNodes(
				grafcetWith([
					[
						"step-0",
						{
							node: IdentifiersBuilder.buildIdentifierNode("X0"),
							initial: true,
						},
					],
					[
						"step-1",
						{
							node: IdentifiersBuilder.buildIdentifierNode("X1"),
							initial: false,
						},
					],
				]),
			);

			const assigns = nodes.flatMap((n) =>
				new FinderVisitor<AssignStatementNode>("ASSIGN_STATEMENT").visit(n),
			);
			expect(
				assigns.some(
					(n) =>
						(n.left as any).value === "X0" && (n.right as any).value === true,
				),
			).toBe(true);
		});

		it("garde l'initiale d'un réseau sur toutes les étapes de ce réseau", () => {
			const nodes = GrafcetCompiler.buildInitializationNodes(
				grafcetWith([
					stepEntry(0, true),
					stepEntry(1, false),
					stepEntry(2, false),
				]),
			);

			expect(nodes.map(describeInitialization)).toEqual([
				{ guard: ["X0", "X1", "X2"], activated: [["X0", true]] },
			]);
		});

		it("active ensemble les initiales d'un même réseau", () => {
			const nodes = GrafcetCompiler.buildInitializationNodes(
				grafcetWith([
					stepEntry(0, true),
					stepEntry(1, false),
					stepEntry(10, true),
				]),
			);

			expect(nodes.map(describeInitialization)).toEqual([
				{
					guard: ["X0", "X1", "X10"],
					activated: [
						["X0", true],
						["X10", true],
					],
				},
			]);
		});

		it("réarme chaque réseau indépendamment", () => {
			const nodes = GrafcetCompiler.buildInitializationNodes(
				grafcetWith(
					[
						stepEntry(0, true),
						stepEntry(1, false),
						stepEntry(10, true),
						stepEntry(11, false),
					],
					[
						[0, 1],
						[10, 11],
					],
				),
			);

			expect(nodes.map(describeInitialization)).toEqual([
				{ guard: ["X0", "X1"], activated: [["X0", true]] },
				{ guard: ["X10", "X11"], activated: [["X10", true]] },
			]);
		});

		it("garde une étape initiale seule par un simple NOT", () => {
			const nodes = GrafcetCompiler.buildInitializationNodes(
				grafcetWith([stepEntry(0, true)]),
			);

			expect((nodes[0] as any).condition.type).toBe("UNARY_EXPRESSION");
			expect(nodes.map(describeInitialization)).toEqual([
				{ guard: ["X0"], activated: [["X0", true]] },
			]);
		});

		it("lève si aucune étape initiale", () => {
			expect(() =>
				GrafcetCompiler.buildInitializationNodes(
					grafcetWith([stepEntry(0, false), stepEntry(1, false)]),
				),
			).toThrow("Grafcet must have at least one initial step");
		});
	});
});
