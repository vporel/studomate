import { Dialect } from "@/expression-language/dialect.enum";
import { analyserEnvironment } from "@tests/utils/test-helpers";
import {
	ActionExecutionMode,
	ActionType,
} from "@/schemas/grafcet/action.schema";
import ActionBuilder from "@/schemas/grafcet/builders/action.builder";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import StepBuilder from "@/schemas/grafcet/builders/step.builder";
import ConnectionBuilder from "@/schemas/grafcet/builders/connection.builder";
import VariableBuilder from "@/schemas/variable/builders/variable.builder";
import ActionAnalyser from "./action.analyser";
import UnauthorizedNodeException from "@/simulator/interpreter/semantic-analyser/exceptions/unauthorized-node.exception";
import { actionLink } from "@tests/utils/grafcet-factory";

describe("ActionAnalyser", () => {
	const analyser = new ActionAnalyser();

	describe("edges", () => {
		const analyseBoth = (expression: string, type: ActionType) => {
			const action = new ActionBuilder()
				.id("action-1")
				.expression(expression)
				.type(type)
				.executionMode(ActionExecutionMode.RISING_EDGE)
				.build();
			const grafcet = new GrafcetBuilder().addAction(action).build();
			const env = analyserEnvironment([
				new VariableBuilder()
					.id("v1")
					.mnemonic("a")
					.type("BOOL")
					.zone("memory")
					.build(),
				new VariableBuilder()
					.id("v2")
					.mnemonic("cpt")
					.type("INT")
					.zone("memory")
					.build(),
			]);
			return [
				...analyser.analyseIsolated(action, { dialect: Dialect.FR }),
				...analyser.analyseInContext(action, grafcet, env, Dialect.FR),
			].map((i) => i.code);
		};

		it.each([
			["↑a", ActionType.BOOLEAN_VARIABLE],
			["cpt := cpt + (↑a)", ActionType.NUMERIC_VARIABLE],
			["↓(a ET ↑a)", ActionType.BOOLEAN_VARIABLE],
		])("reports only the dedicated edge issue: %s", (expression, type) => {
			const codes = analyseBoth(expression, type).filter(
				(code) =>
					code !== "ACTION_NOT_CONNECTED_TO_STEP" &&
					code !== "ACTION_INCOMPATIBLE_EXECUTION_MODE",
			);
			expect(codes).toEqual(["ACTION_EDGE_NOT_ALLOWED"]);
		});
	});

	describe("analyseIsolated", () => {
		it("returns no issues for TEXT action", () => {
			// Description littérale (niveau 1 GRAFCET), forme normale et attendue.
			const action = new ActionBuilder()
				.id("action-1")
				.expression("Some text")
				.type(ActionType.TEXT)
				.build();

			const issues = analyser.analyseIsolated(action, { dialect: Dialect.FR });

			expect(issues).toHaveLength(0);
		});

		it("reports an unparsable expression with the original error as cause", () => {
			const action = new ActionBuilder()
				.id("action-1")
				.expression("A ET ET")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.SET)
				.build();

			const issues = analyser.analyseIsolated(action, { dialect: Dialect.FR });

			const issue = issues.find((i) => i.code === "ACTION_INVALID_EXPRESSION");
			expect(issue?.severity).toBe("error");
			expect(issue?.cause).toBeInstanceOf(Error);
		});

		it("detects empty expression for non-TEXT action", () => {
			const action = new ActionBuilder()
				.id("action-1")
				.expression("")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.SET)
				.build();

			const issues = analyser.analyseIsolated(action, { dialect: Dialect.FR });

			const emptyExprIssue = issues.find(
				(i) => i.code === "ACTION_EMPTY_EXPRESSION",
			);
			expect(emptyExprIssue).toBeDefined();
			expect(emptyExprIssue?.severity).toBe("warning");
		});

		it("validates BOOLEAN_VARIABLE action must be identifier", () => {
			const action = new ActionBuilder()
				.id("action-1")
				.expression("x := VRAI")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.SET)
				.build();

			const issues = analyser.analyseIsolated(action, { dialect: Dialect.FR });

			const identifierIssue = issues.find(
				(i) => i.code === "ACTION_BOOLEAN_MUST_BE_IDENTIFIER",
			);
			expect(identifierIssue).toBeDefined();
			expect(identifierIssue?.severity).toBe("error");
		});

		it("accepts identifier for BOOLEAN_VARIABLE action", () => {
			const action = new ActionBuilder()
				.id("action-1")
				.expression("sensor")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.SET)
				.build();

			const issues = analyser.analyseIsolated(action, { dialect: Dialect.FR });

			const identifierIssues = issues.filter(
				(i) => i.code === "ACTION_BOOLEAN_MUST_BE_IDENTIFIER",
			);
			expect(identifierIssues).toHaveLength(0);
		});

		it("validates NUMERIC_VARIABLE action must be assignment", () => {
			const action = new ActionBuilder()
				.id("action-1")
				.expression("counter")
				.type(ActionType.NUMERIC_VARIABLE)
				.executionMode(ActionExecutionMode.CONTINUOUS)
				.build();

			const issues = analyser.analyseIsolated(action, { dialect: Dialect.FR });

			const assignIssue = issues.find(
				(i) =>
					i.code === "ACTION_NUMERIC_MUST_BE_ASSIGNMENT" ||
					i.code === "ACTION_STRING_MUST_BE_ASSIGNMENT",
			);
			expect(assignIssue).toBeDefined();
			expect(assignIssue?.severity).toBe("error");
		});

		it("accepts assignment for NUMERIC_VARIABLE action", () => {
			const action = new ActionBuilder()
				.id("action-1")
				.expression("counter := counter + 1")
				.type(ActionType.NUMERIC_VARIABLE)
				.executionMode(ActionExecutionMode.CONTINUOUS)
				.build();

			const issues = analyser.analyseIsolated(action, { dialect: Dialect.FR });

			const assignIssues = issues.filter(
				(i) =>
					i.code === "ACTION_NUMERIC_MUST_BE_ASSIGNMENT" ||
					i.code === "ACTION_STRING_MUST_BE_ASSIGNMENT",
			);
			expect(assignIssues).toHaveLength(0);
		});

		it("validates STRING_VARIABLE action must be assignment", () => {
			const action = new ActionBuilder()
				.id("action-1")
				.expression("message")
				.type(ActionType.STRING_VARIABLE)
				.executionMode(ActionExecutionMode.RISING_EDGE)
				.build();

			const issues = analyser.analyseIsolated(action, { dialect: Dialect.FR });

			const assignIssue = issues.find(
				(i) =>
					i.code === "ACTION_NUMERIC_MUST_BE_ASSIGNMENT" ||
					i.code === "ACTION_STRING_MUST_BE_ASSIGNMENT",
			);
			expect(assignIssue).toBeDefined();
			expect(assignIssue?.severity).toBe("error");
		});

		it("accepts assignment for STRING_VARIABLE action", () => {
			const action = new ActionBuilder()
				.id("action-1")
				.expression('msg := "Hello"')
				.type(ActionType.STRING_VARIABLE)
				.executionMode(ActionExecutionMode.RISING_EDGE)
				.build();

			const issues = analyser.analyseIsolated(action, { dialect: Dialect.FR });

			const assignIssues = issues.filter(
				(i) =>
					i.code === "ACTION_NUMERIC_MUST_BE_ASSIGNMENT" ||
					i.code === "ACTION_STRING_MUST_BE_ASSIGNMENT",
			);
			expect(assignIssues).toHaveLength(0);
		});

		it("detects invalid execution mode for action type", () => {
			const action = new ActionBuilder()
				.id("action-1")
				.expression("sensor")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(null)
				.build();

			const issues = analyser.analyseIsolated(action, { dialect: Dialect.FR });

			const modeIssue = issues.find(
				(i) => i.code === "ACTION_INCOMPATIBLE_EXECUTION_MODE",
			);
			expect(modeIssue).toBeDefined();
			expect(modeIssue?.severity).toBe("error");
		});

		it("detects parsing errors in expression", () => {
			const action = new ActionBuilder()
				.id("action-1")
				.expression("x := + +")
				.type(ActionType.NUMERIC_VARIABLE)
				.executionMode(ActionExecutionMode.CONTINUOUS)
				.build();

			const issues = analyser.analyseIsolated(action, { dialect: Dialect.FR });

			expect(issues.length).toBeGreaterThan(0);
			expect(issues.some((i) => i.severity === "error")).toBe(true);
		});
	});

	describe("analyseInContext", () => {
		it("returns empty for TEXT action", () => {
			const action = new ActionBuilder()
				.id("action-1")
				.expression("Text")
				.type(ActionType.TEXT)
				.build();
			const grafcet = new GrafcetBuilder().id("grafcet-1").build();

			const issues = analyser.analyseInContext(
				action,
				grafcet,
				analyserEnvironment(),
				Dialect.FR,
			);

			expect(issues).toHaveLength(0);
		});

		it("detects action not connected to step", () => {
			const action = new ActionBuilder()
				.id("action-1")
				.expression("sensor")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.SET)
				.build();
			const grafcet = new GrafcetBuilder().id("grafcet-1").build();

			const issues = analyser.analyseInContext(
				action,
				grafcet,
				analyserEnvironment(),
				Dialect.FR,
			);

			const connectionIssue = issues.find(
				(i) => i.code === "ACTION_NOT_CONNECTED_TO_STEP",
			);
			expect(connectionIssue).toBeDefined();
			expect(connectionIssue?.severity).toBe("error");
		});

		it("does not throw when the action is connected to a non-step element", () => {
			const action = new ActionBuilder()
				.id("action-1")
				.expression("sensor")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.SET)
				.build();
			const connection = new ConnectionBuilder()
				.id("c1")
				.source("transition", "trans-1", "source:successor")
				.target("action", "action-1", "target:predecessor")
				.build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addAction(action)
				.addConnections(connection)
				.build();

			expect(() =>
				analyser.analyseInContext(
					action,
					grafcet,
					analyserEnvironment(),
					Dialect.FR,
				),
			).not.toThrow();
		});

		it.each(["flag := t1/VRAI/5s", "flag := 5s/VRAI"])(
			"refuses a timer declaration in an action (%s)",
			(expression) => {
				const flag = new VariableBuilder()
					.id("var-1")
					.mnemonic("flag")
					.zone("memory")
					.type("BOOL")
					.build();
				const action = new ActionBuilder()
					.id("action-1")
					.expression(expression)
					.type(ActionType.NUMERIC_VARIABLE)
					.executionMode(ActionExecutionMode.CONTINUOUS)
					.build();
				const step = new StepBuilder().id("step-1").number(1).initial().build();
				const c1 = new ConnectionBuilder()
					.id("c1")
					.source("step", "step-1", "source:action")
					.target("action", "action-1", "target:predecessor")
					.build();
				const grafcet = new GrafcetBuilder()
					.id("grafcet-1")
					.addStep(step)
					.addAction(action)
					.addConnection(c1)
					.build();

				const issues = analyser.analyseInContext(
					action,
					grafcet,
					analyserEnvironment([flag]),
					Dialect.FR,
				);

				const issue = issues.find(
					(i) => i.code === "ACTION_INVALID_EXPRESSION",
				);
				expect(issue?.cause).toBeInstanceOf(UnauthorizedNodeException);
				expect((issue?.cause as UnauthorizedNodeException).getNodeType()).toBe(
					"TIMER_STRING_DECLARATION",
				);
			},
		);

		it("validates variable types in numeric assignment", () => {
			const boolVar = new VariableBuilder()
				.id("var-1")
				.mnemonic("boolVar")
				.zone("memory")
				.type("BOOL")
				.build();
			const action = new ActionBuilder()
				.id("action-1")
				.expression("boolVar := 10")
				.type(ActionType.NUMERIC_VARIABLE)
				.executionMode(ActionExecutionMode.CONTINUOUS)
				.build();
			const step = new StepBuilder().id("step-1").number(1).initial().build();
			const c1 = new ConnectionBuilder()
				.id("c1")
				.source("step", "step-1", "source:action")
				.target("action", "action-1", "target:predecessor")
				.build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addStep(step)
				.addAction(action)
				.addConnection(c1)
				.build();

			const issues = analyser.analyseInContext(
				action,
				grafcet,
				analyserEnvironment([boolVar]),
				Dialect.FR,
			);

			const typeIssue = issues.find(
				(i) =>
					i.code === "ACTION_NUMERIC_TYPE_MISMATCH" ||
					i.code === "ACTION_STRING_TYPE_MISMATCH" ||
					i.code === "ACTION_INVALID_EXPRESSION",
			);
			expect(typeIssue).toBeDefined();
		});

		it("accepts correct variable types in numeric assignment", () => {
			const intVar = new VariableBuilder()
				.id("var-1")
				.mnemonic("counter")
				.zone("memory")
				.type("INT")
				.build();
			const action = new ActionBuilder()
				.id("action-1")
				.expression("counter := counter + 1")
				.type(ActionType.NUMERIC_VARIABLE)
				.executionMode(ActionExecutionMode.CONTINUOUS)
				.build();
			const step = new StepBuilder().id("step-1").number(1).initial().build();
			const c1 = new ConnectionBuilder()
				.id("c1")
				.source("step", "step-1", "source:action")
				.target("action", "action-1", "target:predecessor")
				.build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addStep(step)
				.addAction(action)
				.addConnection(c1)
				.build();

			const issues = analyser.analyseInContext(
				action,
				grafcet,
				analyserEnvironment([intVar]),
				Dialect.FR,
			);

			const typeIssues = issues.filter(
				(i) =>
					i.code === "ACTION_NUMERIC_TYPE_MISMATCH" ||
					i.code === "ACTION_STRING_TYPE_MISMATCH",
			);
			expect(typeIssues).toHaveLength(0);
		});

		it("detects a constant division by zero", () => {
			const intVar = new VariableBuilder()
				.id("var-1")
				.mnemonic("counter")
				.zone("memory")
				.type("INT")
				.build();
			const action = new ActionBuilder()
				.id("action-1")
				.expression("counter := 1 / 0")
				.type(ActionType.NUMERIC_VARIABLE)
				.executionMode(ActionExecutionMode.CONTINUOUS)
				.build();
			const step = new StepBuilder().id("step-1").number(1).initial().build();
			const c1 = new ConnectionBuilder()
				.id("c1")
				.source("step", "step-1", "source:action")
				.target("action", "action-1", "target:predecessor")
				.build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addStep(step)
				.addAction(action)
				.addConnection(c1)
				.build();

			const issues = analyser.analyseInContext(
				action,
				grafcet,
				analyserEnvironment([intVar]),
				Dialect.FR,
			);

			const divisionIssue = issues.find(
				(i) => i.code === "ACTION_INVALID_EXPRESSION",
			);
			expect(divisionIssue).toBeDefined();
			expect(divisionIssue?.severity).toBe("error");
		});

		it("signale une affectation qui rétrécit un DINT dans un INT sans conversion", () => {
			const small = new VariableBuilder()
				.id("v-i")
				.mnemonic("niveau")
				.zone("memory")
				.type("INT")
				.build();
			const wide = new VariableBuilder()
				.id("v-d")
				.mnemonic("inter")
				.zone("memory")
				.type("DINT")
				.build();
			const grafcetWith = (expression: string) => {
				const action = new ActionBuilder()
					.id("action-1")
					.expression(expression)
					.type(ActionType.NUMERIC_VARIABLE)
					.executionMode(ActionExecutionMode.CONTINUOUS)
					.build();
				const step = new StepBuilder().id("step-1").number(1).initial().build();
				const grafcet = new GrafcetBuilder()
					.id("grafcet-1")
					.addStep(step)
					.addAction(action)
					.addConnection(
						new ConnectionBuilder()
							.id("c1")
							.source("step", "step-1", "source:action")
							.target("action", "action-1", "target:predecessor")
							.build(),
					)
					.build();
				return analyser
					.analyseInContext(
						action,
						grafcet,
						analyserEnvironment([small, wide]),
						Dialect.FR,
					)
					.map((i) => i.code);
			};

			expect(grafcetWith("niveau := inter / 276")).toContain(
				"ACTION_INVALID_EXPRESSION",
			);
			expect(grafcetWith("niveau := DINT_TO_INT(inter / 276)")).not.toContain(
				"ACTION_INVALID_EXPRESSION",
			);
		});

		it("validates variable types in string assignment", () => {
			const intVar = new VariableBuilder()
				.id("var-1")
				.mnemonic("counter")
				.zone("memory")
				.type("INT")
				.build();
			const action = new ActionBuilder()
				.id("action-1")
				.expression('counter := "text"')
				.type(ActionType.STRING_VARIABLE)
				.executionMode(ActionExecutionMode.RISING_EDGE)
				.build();
			const step = new StepBuilder().id("step-1").number(1).initial().build();
			const c1 = new ConnectionBuilder()
				.id("c1")
				.source("step", "step-1", "source:action")
				.target("action", "action-1", "target:predecessor")
				.build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addStep(step)
				.addAction(action)
				.addConnection(c1)
				.build();

			const issues = analyser.analyseInContext(
				action,
				grafcet,
				analyserEnvironment([intVar]),
				Dialect.FR,
			);

			const typeIssue = issues.find(
				(i) =>
					i.code === "ACTION_NUMERIC_TYPE_MISMATCH" ||
					i.code === "ACTION_STRING_TYPE_MISMATCH" ||
					i.code === "ACTION_INVALID_EXPRESSION",
			);
			expect(typeIssue).toBeDefined();
		});

		it("detects a boolean action writing to an input variable", () => {
			const inputVar = new VariableBuilder()
				.id("var-1")
				.mnemonic("sensor")
				.zone("logic-input")
				.type("BOOL")
				.build();
			const action = new ActionBuilder()
				.id("action-1")
				.expression("sensor")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.CONTINUOUS)
				.build();
			const step = new StepBuilder().id("step-1").number(1).initial().build();
			const c1 = new ConnectionBuilder()
				.id("c1")
				.source("step", "step-1", "source:action")
				.target("action", "action-1", "target:predecessor")
				.build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addStep(step)
				.addAction(action)
				.addConnection(c1)
				.build();

			const issues = analyser.analyseInContext(
				action,
				grafcet,
				analyserEnvironment([inputVar]),
				Dialect.FR,
			);

			const inputIssue = issues.find(
				(i) => i.code === "ACTION_VARIABLE_IS_INPUT",
			);
			expect(inputIssue).toBeDefined();
			expect(inputIssue?.severity).toBe("error");
		});

		it("rejects a numeric action assigning to an input variable (already caught upstream)", () => {
			// SemanticAnalyserVisitor lève déjà sur une affectation vers une variable IN ; le
			// message générique ACTION_INVALID_EXPRESSION suffit, ACTION_VARIABLE_IS_INPUT est
			// réservé aux actions booléennes (référence directe, jamais interceptée en amont).
			const inputVar = new VariableBuilder()
				.id("var-1")
				.mnemonic("counter")
				.zone("analog-input")
				.type("INT")
				.build();
			const action = new ActionBuilder()
				.id("action-1")
				.expression("counter := 5")
				.type(ActionType.NUMERIC_VARIABLE)
				.executionMode(ActionExecutionMode.CONTINUOUS)
				.build();
			const step = new StepBuilder().id("step-1").number(1).initial().build();
			const c1 = new ConnectionBuilder()
				.id("c1")
				.source("step", "step-1", "source:action")
				.target("action", "action-1", "target:predecessor")
				.build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addStep(step)
				.addAction(action)
				.addConnection(c1)
				.build();

			const issues = analyser.analyseInContext(
				action,
				grafcet,
				analyserEnvironment([inputVar]),
				Dialect.FR,
			);

			expect(
				issues.find((i) => i.code === "ACTION_INVALID_EXPRESSION"),
			).toBeDefined();
			expect(
				issues.find((i) => i.code === "ACTION_VARIABLE_IS_INPUT"),
			).toBeUndefined();
		});

		it("accepts a boolean action writing to a memory variable", () => {
			const memoryVar = new VariableBuilder()
				.id("var-1")
				.mnemonic("flag")
				.zone("memory")
				.type("BOOL")
				.build();
			const action = new ActionBuilder()
				.id("action-1")
				.expression("flag")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.CONTINUOUS)
				.build();
			const step = new StepBuilder().id("step-1").number(1).initial().build();
			const c1 = new ConnectionBuilder()
				.id("c1")
				.source("step", "step-1", "source:action")
				.target("action", "action-1", "target:predecessor")
				.build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addStep(step)
				.addAction(action)
				.addConnection(c1)
				.build();

			const issues = analyser.analyseInContext(
				action,
				grafcet,
				analyserEnvironment([memoryVar]),
				Dialect.FR,
			);

			expect(
				issues.find((i) => i.code === "ACTION_VARIABLE_IS_INPUT"),
			).toBeUndefined();
		});

		it("detects a boolean action writing to a step variable X{n}", () => {
			const x1 = new VariableBuilder()
				.id("x1")
				.mnemonic("X1")
				.zone("memory")
				.type("BOOL")
				.build();
			const action = new ActionBuilder()
				.id("action-1")
				.expression("X1")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.SET)
				.build();
			const step1 = new StepBuilder().id("step-1").number(1).initial().build();
			const step2 = new StepBuilder().id("step-2").number(2).build();
			const c1 = new ConnectionBuilder()
				.id("c1")
				.source("step", "step-2", "source:action")
				.target("action", "action-1", "target:predecessor")
				.build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addSteps(step1, step2)
				.addAction(action)
				.addConnection(c1)
				.build();

			const issues = analyser.analyseInContext(
				action,
				grafcet,
				analyserEnvironment([x1]),
				Dialect.FR,
			);

			const readonlyIssue = issues.find(
				(i) => i.code === "ACTION_STEP_VARIABLE_READONLY",
			);
			expect(readonlyIssue).toBeDefined();
			expect(readonlyIssue?.severity).toBe("error");
		});

		it("detects a SET/RESET conflict on the same step for the same variable", () => {
			const setAction = new ActionBuilder()
				.id("action-set")
				.expression("flag")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.SET)
				.build();
			const resetAction = new ActionBuilder()
				.id("action-reset")
				.expression("flag")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.RESET)
				.build();
			const memoryVar = new VariableBuilder()
				.id("var-1")
				.mnemonic("flag")
				.zone("memory")
				.type("BOOL")
				.build();
			const step = new StepBuilder().id("step-1").number(1).initial().build();
			const c1 = new ConnectionBuilder()
				.id("c1")
				.source("step", "step-1", "source:action")
				.target("action", "action-set", "target:predecessor")
				.build();
			const c2 = new ConnectionBuilder()
				.id("c2")
				.source("step", "step-1", "source:action")
				.target("action", "action-reset", "target:predecessor")
				.build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addStep(step)
				.addActions(setAction, resetAction)
				.addConnections(c1, c2)
				.build();

			const issues = analyser.analyseInContext(
				setAction,
				grafcet,
				analyserEnvironment([memoryVar]),
				Dialect.FR,
			);

			const conflictIssue = issues.find(
				(i) => i.code === "ACTION_SET_RESET_CONFLICT_SAME_STEP",
			);
			expect(conflictIssue).toBeDefined();
			expect(conflictIssue?.severity).toBe("error");
		});

		it("accepts SET and RESET on the same variable from different steps", () => {
			const setAction = new ActionBuilder()
				.id("action-set")
				.expression("flag")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.SET)
				.build();
			const resetAction = new ActionBuilder()
				.id("action-reset")
				.expression("flag")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.RESET)
				.build();
			const memoryVar = new VariableBuilder()
				.id("var-1")
				.mnemonic("flag")
				.zone("memory")
				.type("BOOL")
				.build();
			const step1 = new StepBuilder().id("step-1").number(1).initial().build();
			const step2 = new StepBuilder().id("step-2").number(2).build();
			const c1 = new ConnectionBuilder()
				.id("c1")
				.source("step", "step-1", "source:action")
				.target("action", "action-set", "target:predecessor")
				.build();
			const c2 = new ConnectionBuilder()
				.id("c2")
				.source("step", "step-2", "source:action")
				.target("action", "action-reset", "target:predecessor")
				.build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addSteps(step1, step2)
				.addActions(setAction, resetAction)
				.addConnections(c1, c2)
				.build();

			const issues = analyser.analyseInContext(
				setAction,
				grafcet,
				analyserEnvironment([memoryVar]),
				Dialect.FR,
			);

			expect(
				issues.find((i) => i.code === "ACTION_SET_RESET_CONFLICT_SAME_STEP"),
			).toBeUndefined();
		});
		it("detects a boolean action writing to a constant", () => {
			const constant = new VariableBuilder()
				.id("var-1")
				.mnemonic("K")
				.zone("constant")
				.type("BOOL")
				.value("VRAI")
				.build();
			const action = new ActionBuilder()
				.id("action-1")
				.expression("K")
				.type(ActionType.BOOLEAN_VARIABLE)
				.executionMode(ActionExecutionMode.CONTINUOUS)
				.build();
			const step = new StepBuilder().id("step-1").number(1).initial().build();
			const c1 = new ConnectionBuilder()
				.id("c1")
				.source("step", "step-1", "source:action")
				.target("action", "action-1", "target:predecessor")
				.build();
			const grafcet = new GrafcetBuilder()
				.id("grafcet-1")
				.addStep(step)
				.addAction(action)
				.addConnection(c1)
				.build();

			const issues = analyser.analyseInContext(
				action,
				grafcet,
				analyserEnvironment([constant]),
				Dialect.FR,
			);

			expect(
				issues.find((i) => i.code === "ACTION_VARIABLE_IS_CONSTANT")?.severity,
			).toBe("error");
		});
	});
});

describe("ActionAnalyser: chained actions", () => {
	const analyser = new ActionAnalyser();

	const boolAction = (id: string, type = ActionType.BOOLEAN_VARIABLE) =>
		new ActionBuilder()
			.id(id)
			.expression(type === ActionType.TEXT ? "Some text" : "sensor")
			.type(type)
			.executionMode(
				type === ActionType.TEXT ? null : ActionExecutionMode.CONTINUOUS,
			)
			.build();
	function grafcetOf(
		actions: ReturnType<typeof boolAction>[],
		connections: ReturnType<typeof actionLink>[],
		withStep = true,
	) {
		let builder = new GrafcetBuilder().id("g");
		if (withStep)
			builder = builder.addStep(
				new StepBuilder().id("s").number(1).initial().build(),
			);
		for (const action of actions) builder = builder.addAction(action);
		return builder.addConnections(...connections).build();
	}

	const notConnected = (
		grafcet: ReturnType<typeof grafcetOf>,
		actions: ReturnType<typeof boolAction>[],
	) =>
		actions
			.filter((action) =>
				analyser
					.analyseInContext(action, grafcet, analyserEnvironment(), Dialect.FR)
					.some((issue) => issue.code === "ACTION_NOT_CONNECTED_TO_STEP"),
			)
			.map((action) => action.id);

	it("accepts actions chained after an action linked to a step", () => {
		const actions = [boolAction("a1"), boolAction("a2"), boolAction("a3")];
		const grafcet = grafcetOf(actions, [
			actionLink("step", "s", "a1"),
			actionLink("action", "a1", "a2"),
			actionLink("action", "a2", "a3"),
		]);

		expect(notConnected(grafcet, actions)).toEqual([]);
	});

	it("reports a chain detached from its step once, on its first action", () => {
		const actions = [boolAction("a1"), boolAction("a2"), boolAction("a3")];
		const grafcet = grafcetOf(actions, [
			actionLink("action", "a1", "a2"),
			actionLink("action", "a2", "a3"),
		]);

		expect(notConnected(grafcet, actions)).toEqual(["a1"]);
	});

	it("reports a detached chain on its first non-text action when it starts with text actions", () => {
		const actions = [
			boolAction("t1", ActionType.TEXT),
			boolAction("a2"),
			boolAction("a3"),
		];
		const grafcet = grafcetOf(actions, [
			actionLink("action", "t1", "a2"),
			actionLink("action", "a2", "a3"),
		]);

		expect(notConnected(grafcet, actions)).toEqual(["a2"]);
	});

	it("reports every action of a loop of actions", () => {
		const actions = [boolAction("a1"), boolAction("a2")];
		const grafcet = grafcetOf(
			actions,
			[actionLink("action", "a1", "a2"), actionLink("action", "a2", "a1")],
			false,
		);

		expect(notConnected(grafcet, actions)).toEqual(["a1", "a2"]);
	});
});
