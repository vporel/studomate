import { Dialect } from "@/expression-language/dialect.enum";
import CommandsStack from "@/schemas/commands/commands-stack.schema";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import { GrafcetNodeType } from "@/ui/components/grafcet/flow/grafcet-nodes-definitions";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import { createGrafcetStore } from "../grafcet.store";
import { MacroExpansionsGateway } from "../macro-expansions.gateway";

const macroNode = (expansionId = ""): GrafcetNodeType =>
	({
		id: "new-macro",
		type: "macro-step",
		position: { x: 400, y: 400 },
		data: { expansionId },
	}) as GrafcetNodeType;

function buildStore(
	grafcet: Grafcet,
	gateway: Partial<MacroExpansionsGateway> = {},
) {
	const macroExpansions = {
		create: jest.fn(() => "created"),
		duplicate: jest.fn(() => "copy"),
		setMacroNumber: jest.fn(),
		followStepNumberChanges: jest.fn(),
		getPrograms: () => ({}),
		...gateway,
	};
	const store = createGrafcetStore(
		grafcet,
		new CommandsStack<Grafcet>(100),
		() => Dialect.FR,
		undefined,
		macroExpansions,
	);
	return { store, macroExpansions };
}

const emptyGrafcet = () => buildMacroGrafcet({ id: "main", transitions: [] });

describe("GrafcetWorkflowManager — macro-steps", () => {
	it("creates the expansion of a dropped macro-step", () => {
		const { store, macroExpansions } = buildStore(emptyGrafcet());

		store.getState().workflowManager.addDroppedNode(macroNode());

		expect(macroExpansions.create).toHaveBeenCalledTimes(1);
		expect(store.getState().grafcet.macroSteps["new-macro"].data).toEqual({
			expansionId: "created",
		});
	});

	it("adds nothing when the expansion cannot be created", () => {
		const { store } = buildStore(emptyGrafcet(), { create: () => null });

		store.getState().workflowManager.addDroppedNode(macroNode());

		expect(store.getState().grafcet.getMacroSteps()).toEqual([]);
	});

	it("keeps the link of the macro-step when its drop is undone then redone", () => {
		const { store, macroExpansions } = buildStore(emptyGrafcet());
		store.getState().workflowManager.addDroppedNode(macroNode());

		store.getState().commandsStackManager.undoOperation();
		store.getState().commandsStackManager.redoOperation();

		expect(macroExpansions.create).toHaveBeenCalledTimes(1);
		expect(
			store.getState().grafcet.macroSteps["new-macro"].data.expansionId,
		).toBe("created");
	});

	it("adds a transition below a macro-step", () => {
		const { store } = buildStore(
			buildMacroGrafcet({ id: "main", macros: { m: "exp" }, transitions: [] }),
		);

		store.getState().workflowManager.addTransitionAfterStep("main-m");

		expect(store.getState().grafcet.connections[0].source).toMatchObject({
			type: "macro-step",
			id: "main-m",
		});
	});

	it("never removes the entry and exit steps of an expansion", () => {
		const { store } = buildStore(
			buildMacroGrafcet({
				id: "exp",
				macroNumber: 1,
				transitions: [["E", "VRAI", "S"]],
			}),
		);

		store.getState().workflowManager.deleteNodes(["exp-E", "exp-S", "exp-t0"]);

		const { grafcet, nodes } = store.getState();
		expect(Object.keys(grafcet.steps).sort()).toEqual(["exp-E", "exp-S"]);
		expect(grafcet.transitions).toEqual({});
		expect(nodes.every((node) => node.deletable === false)).toBe(true);
	});

	describe("paste", () => {
		const paste = (
			store: ReturnType<typeof buildStore>["store"],
			ids: string[],
		) => {
			store.getState().viewManager.rfInstance = {
				screenToFlowPosition: (p: { x: number; y: number }) => p,
				getNodesBounds: () => ({ x: 0, y: 0, width: 40, height: 40 }),
			} as any;
			store.getState().viewManager.focus = jest.fn();
			const { nodes, copyCutPasteManager } = store.getState();
			copyCutPasteManager.copyElements(
				nodes.filter((n) => ids.includes(n.id)),
				[],
			);
			return copyCutPasteManager.pasteElements().addedNodes;
		};

		it("gives a pasted macro-step a copy of its expansion", () => {
			const { store, macroExpansions } = buildStore(
				buildMacroGrafcet({
					id: "main",
					macros: { m: "exp" },
					transitions: [],
				}),
			);

			const [pasted] = paste(store, ["main-m"]);

			expect(macroExpansions.duplicate).toHaveBeenCalledWith("exp");
			expect(pasted.data).toEqual({ expansionId: "copy" });
		});

		it("creates a new expansion when the copied one no longer exists", () => {
			const { store } = buildStore(
				buildMacroGrafcet({
					id: "main",
					macros: { m: "gone" },
					transitions: [],
				}),
				{ duplicate: () => null },
			);

			const [pasted] = paste(store, ["main-m"]);

			expect(pasted.data).toEqual({ expansionId: "created" });
		});

		it("pastes an entry step as an ordinary numbered step", () => {
			const { store } = buildStore(
				buildMacroGrafcet({ id: "exp", macroNumber: 5, transitions: [] }),
			);

			const [pasted] = paste(store, ["exp-E"]);

			expect(pasted.data).toEqual({ number: 50, initial: false });
			expect(pasted.deletable).toBeUndefined();
			expect(store.getState().grafcet.steps[pasted.id].data.macroRole).toBe(
				undefined,
			);
		});
	});
});

describe("GrafcetWorkflowManager — macro renumbering", () => {
	function setup() {
		const expansion = buildMacroGrafcet({
			id: "exp",
			macroNumber: 1,
			transitions: [],
		});
		const { store } = buildStore(emptyGrafcet(), {
			getPrograms: () => ({ exp: expansion }),
			setMacroNumber: (_id, number) => {
				expansion.macroNumber = number;
			},
		});
		return { store, expansion, stack: store.getState().commandsStackManager };
	}

	it("renumbers the expansion, then undoes and redoes it", () => {
		const { store, expansion, stack } = setup();

		store.getState().workflowManager.setMacroNumber("exp", 5);
		expect(expansion.macroNumber).toBe(5);
		expect(store.getState().hasCommandsToUndo).toBe(true);

		stack.undoOperation();
		expect(expansion.macroNumber).toBe(1);

		stack.redoOperation();
		expect(expansion.macroNumber).toBe(5);
	});

	it("restores an emptied number", () => {
		const { store, expansion, stack } = setup();

		store.getState().workflowManager.setMacroNumber("exp", "");
		stack.undoOperation();

		expect(expansion.macroNumber).toBe(1);
	});

	it.each([
		["an unchanged number", "exp", 1],
		["a missing expansion", "missing", 5],
	])("adds nothing to the history for %s", (_label, id, number) => {
		const { store, expansion } = setup();

		store.getState().workflowManager.setMacroNumber(id, number);

		expect(expansion.macroNumber).toBe(1);
		expect(store.getState().hasCommandsToUndo).toBe(false);
	});
});

describe("GrafcetWorkflowManager — references follow renumbering", () => {
	const expressionOf = (store: ReturnType<typeof buildStore>["store"]) =>
		store.getState().grafcet.transitions["main-t0"].data.expression;

	function setup() {
		const grafcet = buildMacroGrafcet({
			id: "main",
			transitions: [
				["0", "X1 ET XM3", "1"],
				["1", "VRAI", "0"],
			],
		});
		const followStepNumberChanges = jest.fn();
		const { store } = buildStore(grafcet, { followStepNumberChanges });
		return { store, followStepNumberChanges };
	}

	it("rewrites the grafcet and the project when a step is renumbered, and undoes both", () => {
		const { store, followStepNumberChanges } = setup();

		store.getState().workflowManager.updateNodeData("main-1", { number: 5 });

		expect(expressionOf(store)).toBe("X5 ET XM3");
		expect(followStepNumberChanges).toHaveBeenLastCalledWith(
			[{ kind: "step", from: 1, to: 5 }],
			"main",
		);

		store.getState().commandsStackManager.undoOperation();
		expect(expressionOf(store)).toBe("X1 ET XM3");
		expect(followStepNumberChanges).toHaveBeenLastCalledWith(
			[{ kind: "step", from: 5, to: 1 }],
			"main",
		);
		expect(store.getState().grafcet.steps["main-1"].data.number).toBe(1);

		store.getState().commandsStackManager.redoOperation();
		expect(expressionOf(store)).toBe("X5 ET XM3");
	});

	it("leaves the references alone when the new number is taken or empty", () => {
		const { store, followStepNumberChanges } = setup();

		store.getState().workflowManager.updateNodeData("main-1", { number: 0 });
		store.getState().workflowManager.updateNodeData("main-1", { number: "" });

		expect(expressionOf(store)).toBe("X1 ET XM3");
		expect(followStepNumberChanges).not.toHaveBeenCalled();
	});

	it("leaves the references alone when another property changes", () => {
		const { store, followStepNumberChanges } = setup();

		store
			.getState()
			.workflowManager.updateNodeData("main-1", { initial: true });

		expect(followStepNumberChanges).not.toHaveBeenCalled();
	});

	it("follows a renumbered macro as one undoable operation", () => {
		const expansion = buildMacroGrafcet({
			id: "exp",
			macroNumber: 3,
			transitions: [["E", "VRAI", "S"]],
		});
		const grafcet = buildMacroGrafcet({
			id: "main",
			transitions: [["0", "XM3 ET XE3", "0"]],
		});
		const followStepNumberChanges = jest.fn();
		const { store } = buildStore(grafcet, {
			getPrograms: () => ({ exp: expansion }),
			setMacroNumber: (_id, number) => {
				expansion.macroNumber = number;
			},
			followStepNumberChanges,
		});

		store.getState().workflowManager.setMacroNumber("exp", 9);

		expect(expressionOf(store)).toBe("XM9 ET XE9");
		expect(followStepNumberChanges).toHaveBeenCalledTimes(1);

		store.getState().commandsStackManager.undoOperation();
		expect(expressionOf(store)).toBe("XM3 ET XE3");
		expect(expansion.macroNumber).toBe(3);
	});
});
