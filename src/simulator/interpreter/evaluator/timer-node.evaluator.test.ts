import TimerNodeEvaluator from "./timer-node.evaluator";
import { Environment } from "@/simulator/interpreter/environment/environment";
import EnvVariable from "@/simulator/interpreter/environment/env-variable";
import { TimerNode } from "@/expression-language/ast/nodes/blocks";
import { IdentifierNode } from "@/expression-language/ast/nodes/identifiers";
import IdentifiersBuilder from "@/expression-language/ast/builders/identifiers.builder";
import BlocksBuilder from "@/expression-language/ast/builders/blocks.builder";
import { BaseVisitor } from "@/expression-language/ast/visitors/base.visitor";
import { EnvVariableValue } from "@/simulator/interpreter/environment/env-variable";

class MockVisitor extends BaseVisitor<EnvVariableValue> {
	private env: Environment;

	constructor(env: Environment) {
		super();
		this.env = env;
	}

	protected visitIdentifierNode(node: IdentifierNode): EnvVariableValue {
		return this.env.getVariableValueByName(node.value);
	}

	protected visitBooleanNode(node: any): EnvVariableValue {
		return node.value;
	}

	protected visitNumberNode(node: any): EnvVariableValue {
		return node.value;
	}

	protected visitStringNode(node: any): EnvVariableValue {
		return node.value;
	}

	protected visitUnaryExpressionNode(): EnvVariableValue {
		return false;
	}

	protected visitEdgeExpressionNode(): EnvVariableValue {
		return false;
	}

	protected visitArithmeticExpressionNode(): EnvVariableValue {
		return 0;
	}

	protected visitComparisonExpressionNode(): EnvVariableValue {
		return false;
	}

	protected visitLogicalExpressionNode(): EnvVariableValue {
		return false;
	}

	protected visitConversionExpressionNode(): EnvVariableValue {
		return 0;
	}

	protected visitAssignStatementNode(): EnvVariableValue {
		return 0;
	}

	protected visitIfControlNode(): EnvVariableValue {
		return 0;
	}

	protected visitTimerBlockNode(): EnvVariableValue {
		return false;
	}

	protected visitTimerStringDeclarationNode(): EnvVariableValue {
		return false;
	}

	protected visitCounterBlockNode(): EnvVariableValue {
		return false;
	}
}

describe("TimerNodeEvaluator", () => {
	let env: Environment;
	let visitor: MockVisitor;
	let evaluator: TimerNodeEvaluator;

	beforeEach(() => {
		const input = new EnvVariable("id_input", "input", "boolean", "IN");
		const lastInput = new EnvVariable(
			"id_lastInput",
			"lastInput",
			"boolean",
			"INOUT",
		);
		const output = new EnvVariable("id_output", "output", "boolean", "OUT");
		const presetTime = new EnvVariable(
			"id_presetTime",
			"presetTime",
			"number",
			"IN",
		);
		const elapsedTime = new EnvVariable(
			"id_elapsedTime",
			"elapsedTime",
			"number",
			"INOUT",
		);

		input.setValue(false);
		lastInput.setValue(false);
		output.setValue(false);
		presetTime.setValue(100);
		elapsedTime.setValue(0);

		env = new Environment([input, lastInput, output, presetTime, elapsedTime]);
		visitor = new MockVisitor(env);
		evaluator = new TimerNodeEvaluator(env, visitor, { deltaTimeMs: 10 });
	});

	const createTimerNode = (type: "TON" | "TOF" | "TP"): TimerNode => {
		return BlocksBuilder.buildTimerNode(
			type,
			IdentifiersBuilder.buildIdentifierNode("input", 0),
			IdentifiersBuilder.buildIdentifierNode("lastInput", 0),
			IdentifiersBuilder.buildIdentifierNode("presetTime", 0),
			IdentifiersBuilder.buildIdentifierNode("elapsedTime", 0),
			IdentifiersBuilder.buildIdentifierNode("output", 0),
		);
	};

	describe("TON (On-Delay Timer)", () => {
		it("starts timing on rising edge", () => {
			const timer = createTimerNode("TON");
			env.setVariableValueByName("input", true);

			const result = evaluator.evaluate(timer);

			expect(result).toBe(false); // Not yet timed out
			expect(env.getVariableValueByName("output")).toBe(false);
			expect(env.getVariableValueByName("lastInput")).toBe(true);
		});

		it("outputs true after preset time", () => {
			const timer = createTimerNode("TON");
			env.setVariableValueByName("input", true);
			env.setVariableValueByName("lastInput", true);
			env.setVariableValueByName("elapsedTime", 100);

			const result = evaluator.evaluate(timer);

			expect(result).toBe(true);
			expect(env.getVariableValueByName("output")).toBe(true);
		});

		it("increments elapsed time while input is true", () => {
			const timer = createTimerNode("TON");
			env.setVariableValueByName("input", true);
			env.setVariableValueByName("lastInput", true);
			env.setVariableValueByName("elapsedTime", 50);

			evaluator.evaluate(timer);

			expect(env.getVariableValueByName("elapsedTime")).toBe(60);
		});

		it("resets elapsed time when input goes false", () => {
			const timer = createTimerNode("TON");
			env.setVariableValueByName("input", false);
			env.setVariableValueByName("elapsedTime", 50);

			const result = evaluator.evaluate(timer);

			expect(result).toBe(false);
			expect(env.getVariableValueByName("elapsedTime")).toBe(0);
		});

		it("resets output on rising edge", () => {
			const timer = createTimerNode("TON");
			env.setVariableValueByName("input", true);
			env.setVariableValueByName("lastInput", false); // Rising edge
			env.setVariableValueByName("output", true); // Was previously true

			const result = evaluator.evaluate(timer);

			expect(result).toBe(false);
			expect(env.getVariableValueByName("output")).toBe(false);
		});
	});

	describe("TOF (Off-Delay Timer)", () => {
		it("keeps output false at startup while input has never been true", () => {
			const timer = createTimerNode("TOF");
			for (let cycle = 0; cycle < 15; cycle++) {
				expect(evaluator.evaluate(timer)).toBe(false);
			}
			expect(env.getVariableValueByName("output")).toBe(false);
		});

		it("sets output true on falling edge", () => {
			const timer = createTimerNode("TOF");
			env.setVariableValueByName("input", false);
			env.setVariableValueByName("lastInput", true); // Falling edge

			const result = evaluator.evaluate(timer);

			expect(result).toBe(true);
			expect(env.getVariableValueByName("output")).toBe(true);
		});

		it("outputs false after preset time", () => {
			const timer = createTimerNode("TOF");
			env.setVariableValueByName("input", false);
			env.setVariableValueByName("lastInput", false);
			env.setVariableValueByName("elapsedTime", 100);

			const result = evaluator.evaluate(timer);

			expect(result).toBe(false);
		});

		it("increments elapsed time while input is false", () => {
			const timer = createTimerNode("TOF");
			env.setVariableValueByName("input", false);
			env.setVariableValueByName("lastInput", false);
			env.setVariableValueByName("output", true);
			env.setVariableValueByName("elapsedTime", 50);

			evaluator.evaluate(timer);

			expect(env.getVariableValueByName("elapsedTime")).toBe(60);
		});

		it("resets elapsed time when input goes true", () => {
			const timer = createTimerNode("TOF");
			env.setVariableValueByName("input", true);
			env.setVariableValueByName("elapsedTime", 50);

			const result = evaluator.evaluate(timer);

			expect(result).toBe(true);
			expect(env.getVariableValueByName("elapsedTime")).toBe(0);
		});

		it("holds output true for PT after input falls, then keeps it false", () => {
			const timer = createTimerNode("TOF");
			const scan = (input: boolean): boolean => {
				env.setVariableValueByName("input", input);
				return evaluator.evaluate(timer) as boolean;
			};
			expect(scan(true)).toBe(true);
			expect(scan(false)).toBe(true); // falling edge: ET = 0
			for (let elapsed = 10; elapsed < 100; elapsed += 10) {
				expect(scan(false)).toBe(true);
			}
			expect(scan(false)).toBe(false); // ET reaches PT
			expect(scan(false)).toBe(false);
			expect(env.getVariableValueByName("elapsedTime")).toBe(100);
		});

		it("restarts the delay when input comes back true during it", () => {
			const timer = createTimerNode("TOF");
			const scan = (input: boolean): boolean => {
				env.setVariableValueByName("input", input);
				return evaluator.evaluate(timer) as boolean;
			};
			scan(true);
			scan(false);
			scan(false); // ET = 10
			expect(scan(true)).toBe(true);
			expect(env.getVariableValueByName("elapsedTime")).toBe(0);
		});

		it("maintains output true while input is true", () => {
			const timer = createTimerNode("TOF");
			env.setVariableValueByName("input", true);
			env.setVariableValueByName("lastInput", true);

			const result = evaluator.evaluate(timer);

			expect(result).toBe(true);
		});
	});

	describe("TP (Pulse Timer)", () => {
		it("sets output true on rising edge", () => {
			const timer = createTimerNode("TP");
			env.setVariableValueByName("input", true);
			env.setVariableValueByName("lastInput", false); // Rising edge

			const result = evaluator.evaluate(timer);

			expect(result).toBe(true);
			expect(env.getVariableValueByName("output")).toBe(true);
		});

		it("outputs false after preset time", () => {
			const timer = createTimerNode("TP");
			env.setVariableValueByName("input", true);
			env.setVariableValueByName("lastInput", true);
			env.setVariableValueByName("elapsedTime", 100);

			const result = evaluator.evaluate(timer);

			expect(result).toBe(false);
		});

		it("increments elapsed time while pulse active", () => {
			const timer = createTimerNode("TP");
			env.setVariableValueByName("input", true);
			env.setVariableValueByName("lastInput", true);
			env.setVariableValueByName("output", true);
			env.setVariableValueByName("elapsedTime", 50);

			evaluator.evaluate(timer);

			expect(env.getVariableValueByName("elapsedTime")).toBe(60);
		});

		it("resets elapsed time when input goes false", () => {
			const timer = createTimerNode("TP");
			env.setVariableValueByName("input", false);
			env.setVariableValueByName("elapsedTime", 50);

			const result = evaluator.evaluate(timer);

			expect(result).toBe(false);
			expect(env.getVariableValueByName("elapsedTime")).toBe(0);
		});

		it("completes pulse even if input stays true", () => {
			const timer = createTimerNode("TP");

			// Rising edge
			env.setVariableValueByName("input", true);
			env.setVariableValueByName("lastInput", false);
			let result = evaluator.evaluate(timer);
			expect(result).toBe(true);

			// Continue with input true but elapsedTime < presetTime
			env.setVariableValueByName("lastInput", true);
			env.setVariableValueByName("elapsedTime", 50);
			result = evaluator.evaluate(timer);
			expect(result).toBe(true);

			// After preset time
			env.setVariableValueByName("elapsedTime", 100);
			result = evaluator.evaluate(timer);
			expect(result).toBe(false);
		});

		const scan = (timer: TimerNode, input: boolean): boolean => {
			env.setVariableValueByName("input", input);
			return evaluator.evaluate(timer) as boolean;
		};

		it("completes the pulse when input falls before preset time", () => {
			const timer = createTimerNode("TP");
			expect(scan(timer, true)).toBe(true);
			expect(scan(timer, true)).toBe(true);
			// IN falls with ET = 10 < PT = 100: the pulse goes on.
			for (let elapsed = 20; elapsed < 100; elapsed += 10) {
				expect(scan(timer, false)).toBe(true);
			}
			expect(scan(timer, false)).toBe(false); // ET reaches PT
			expect(env.getVariableValueByName("elapsedTime")).toBe(100);
			expect(scan(timer, false)).toBe(false);
			expect(env.getVariableValueByName("elapsedTime")).toBe(0);
		});

		it("ignores a rising edge during the pulse (not retriggerable)", () => {
			const timer = createTimerNode("TP");
			scan(timer, true);
			scan(timer, true); // ET = 10
			scan(timer, false); // ET = 20
			expect(scan(timer, true)).toBe(true); // new rising edge: ET not restarted
			expect(env.getVariableValueByName("elapsedTime")).toBe(30);
			while (scan(timer, true)) {
				// run the pulse to its end
			}
			expect(env.getVariableValueByName("elapsedTime")).toBe(100);
		});

		it("holds ET at PT while input stays true after the pulse, then resets it", () => {
			const timer = createTimerNode("TP");
			while (
				scan(timer, true) ||
				env.getVariableValueByName("elapsedTime") === 0
			) {
				// run the pulse to its end with IN held
			}
			expect(scan(timer, true)).toBe(false);
			expect(env.getVariableValueByName("elapsedTime")).toBe(100);
			expect(scan(timer, false)).toBe(false);
			expect(env.getVariableValueByName("elapsedTime")).toBe(0);
		});

		it("starts a new pulse on the first rising edge after the previous one ended", () => {
			const timer = createTimerNode("TP");
			while (
				scan(timer, true) ||
				env.getVariableValueByName("elapsedTime") === 0
			) {
				// first pulse, IN held
			}
			scan(timer, false);
			expect(scan(timer, true)).toBe(true);
			expect(env.getVariableValueByName("elapsedTime")).toBe(0);
		});
	});

	describe("edge detection", () => {
		it("detects rising edge correctly", () => {
			const timer = createTimerNode("TON");
			env.setVariableValueByName("input", true);
			env.setVariableValueByName("lastInput", false);

			evaluator.evaluate(timer);

			expect(env.getVariableValueByName("lastInput")).toBe(true);
		});

		it("detects falling edge correctly", () => {
			const timer = createTimerNode("TOF");
			env.setVariableValueByName("input", false);
			env.setVariableValueByName("lastInput", true);

			evaluator.evaluate(timer);

			expect(env.getVariableValueByName("lastInput")).toBe(false);
		});
	});

	describe("timing accuracy", () => {
		it("uses deltaTimeMs for timing increments", () => {
			const customEvaluator = new TimerNodeEvaluator(env, visitor, {
				deltaTimeMs: 25,
			});
			const timer = createTimerNode("TON");

			env.setVariableValueByName("input", true);
			env.setVariableValueByName("lastInput", true);
			env.setVariableValueByName("elapsedTime", 0);

			customEvaluator.evaluate(timer);

			expect(env.getVariableValueByName("elapsedTime")).toBe(25);
		});
	});

	describe("PT not a multiple of the scan time", () => {
		const run = (
			type: "TON" | "TOF" | "TP",
			preset: number,
			deltaTimeMs: number,
			inputs: boolean[],
		) => {
			env.setVariableValueByName("presetTime", preset);
			const timer = createTimerNode(type);
			const timed = new TimerNodeEvaluator(env, visitor, { deltaTimeMs });
			return inputs.map((input) => {
				env.setVariableValueByName("input", input);
				const q = timed.evaluate(timer) as boolean;
				return [q, env.getVariableValueByName("elapsedTime")] as const;
			});
		};

		it("TON raises Q on the cycle where ET reaches PT and never exceeds it", () => {
			const steps = run("TON", 250, 100, Array(7).fill(true));
			expect(steps).toEqual([
				[false, 0],
				[false, 100],
				[false, 200],
				[true, 250],
				[true, 250],
				[true, 250],
				[true, 250],
			]);
		});

		it("TON raises Q on the cycle where ET reaches PT when PT is a multiple of the scan", () => {
			const steps = run("TON", 300, 100, Array(5).fill(true));
			expect(steps).toEqual([
				[false, 0],
				[false, 100],
				[false, 200],
				[true, 300],
				[true, 300],
			]);
		});

		it("TON with PT = 0 raises Q on the rising-edge cycle", () => {
			expect(run("TON", 0, 100, [true, true, false])).toEqual([
				[true, 0],
				[true, 0],
				[false, 0],
			]);
		});

		it("TOF drops Q on the cycle where ET reaches PT and never exceeds it", () => {
			const steps = run("TOF", 250, 100, [
				true,
				false,
				false,
				false,
				false,
				false,
			]);
			expect(steps).toEqual([
				[true, 0],
				[true, 0],
				[true, 100],
				[true, 200],
				[false, 250],
				[false, 250],
			]);
		});

		it("TOF with PT = 0 drops Q on the falling-edge cycle", () => {
			expect(run("TOF", 0, 100, [true, false, false])).toEqual([
				[true, 0],
				[false, 0],
				[false, 0],
			]);
		});

		it("TP ends the pulse on the cycle where ET reaches PT and never exceeds it", () => {
			const steps = run("TP", 250, 100, [true, true, true, true, true, false]);
			expect(steps).toEqual([
				[true, 0],
				[true, 100],
				[true, 200],
				[false, 250],
				[false, 250],
				[false, 0],
			]);
		});

		it("TP with PT = 0 produces no pulse", () => {
			expect(run("TP", 0, 100, [true, true, false])).toEqual([
				[false, 0],
				[false, 0],
				[false, 0],
			]);
		});
	});
});
