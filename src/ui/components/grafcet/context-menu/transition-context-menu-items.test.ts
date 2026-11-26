/**
 * @jest-environment jsdom
 */
import { Dialect } from "@/expression-language/dialect.enum";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import TransitionBuilder from "@/schemas/grafcet/builders/transition.builder";
import { ContextMenuItemBaseType } from "@/ui/lib/context-menu/context-menu";
import GrafcetWorkflowManager from "@/ui/stores/grafcet/managers/workflow.manager";
import { toast } from "react-toastify";
import { TransitionNodeType } from "../nodes/TransitionNode";
import transitionContextMenuItems from "./transition-context-menu-items";

jest.mock("react-toastify", () => ({ toast: { error: jest.fn() } }));
jest.mock("@/ui/i18n/translateGlobal", () => ({
	getT: (namespace: string) => (key: string) => `${namespace}.${key}`,
}));

function setup(expression: string, { canEdit = true } = {}) {
	const grafcet = new GrafcetBuilder()
		.addTransition(
			new TransitionBuilder().id("t").expression(expression).build(),
		)
		.build();
	const updateNodeData = jest.fn();
	//The node snapshot is stale on purpose: the menu reads the grafcet
	const [[, edgeItem]] = transitionContextMenuItems(
		{ id: "t", data: { expression: "stale" } } as TransitionNodeType,
		grafcet,
		{ updateNodeData } as unknown as GrafcetWorkflowManager,
		(key) => key,
		{ dialect: Dialect.FR, canEdit },
	);
	const subItems = (edgeItem?.subItems ?? []) as ContextMenuItemBaseType[];
	/** The expression the command would save, from the data stored at that moment. */
	const apply = (label: string, storedExpression = expression) => {
		subItems.find((item) => item.label === label)!.onClick!();
		const [id, update] = updateNodeData.mock.calls.at(-1)!;
		expect(id).toBe("t");
		return update({ expression: storedExpression }).expression;
	};
	return { edgeItem, subItems, apply, updateNodeData };
}

beforeEach(() => jest.clearAllMocks());

const flags = (items: ContextMenuItemBaseType[]) =>
	items.map(({ label, checked, disabled }) => [label, checked, disabled]);

describe("transitionContextMenuItems: edge", () => {
	it("is absent when the page cannot be edited", () => {
		expect(setup("a", { canEdit: false }).edgeItem).toBeUndefined();
	});

	it("checks the edge applied to the whole receptivity", () => {
		expect(flags(setup("↓(a ET b)").subItems)).toEqual([
			["edgeNone", false, undefined],
			["edgeRising", false, undefined],
			["edgeFalling", true, undefined],
		]);
	});

	it("keeps every choice available when an edge would be nested", () => {
		expect(flags(setup("↑a ET b").subItems)).toEqual([
			["edgeNone", true, undefined],
			["edgeRising", false, undefined],
			["edgeFalling", false, undefined],
		]);
	});

	it.each(["edgeRising", "edgeFalling"])(
		"explains with a toast why %s cannot be nested, and keeps the receptivity",
		(label) => {
			expect(setup("↑a ET b").apply(label)).toBe("↑a ET b");
			expect(toast.error).toHaveBeenCalledWith("toasts.nestedEdge");
		},
	);

	it("checks for nesting on the receptivity stored when the choice is made", () => {
		expect(setup("a").apply("edgeRising", "↓a ET b")).toBe("↓a ET b");
		expect(toast.error).toHaveBeenCalledTimes(1);
	});

	it.each([
		["a", "edgeRising"],
		["↑a", "edgeFalling"],
		["↑a ET b", "edgeNone"],
	])("shows no toast on '%s' with %s", (expression, label) => {
		setup(expression).apply(label);
		expect(toast.error).not.toHaveBeenCalled();
	});

	it.each([
		["", "toasts.edgeOnEmptyReceptivity"],
		["a ET", "toasts.edgeOnUnreadableReceptivity"],
	])(
		"stays available on '%s', each choice explaining why nothing changes",
		(expression, message) => {
			const { edgeItem, subItems, apply } = setup(expression);

			expect(edgeItem!.disabled).toBe(false);
			expect(subItems.map((item) => item.checked)).toEqual([
				false,
				false,
				false,
			]);
			for (const { label } of subItems) {
				jest.mocked(toast.error).mockClear();
				expect(apply(label)).toBe(expression);
				expect(toast.error).toHaveBeenCalledWith(message);
			}
		},
	);

	it("is disabled on an assignment", () => {
		expect(setup("a := b").edgeItem!.disabled).toBe(true);
	});

	it("wraps the receptivity stored when the choice is made", () => {
		expect(setup("a").apply("edgeRising", "a ET b")).toBe("↑(a ET b)");
	});

	it("removes the edge", () => {
		expect(setup("↑a").apply("edgeNone")).toBe("a");
	});

	it("saves the receptivity being typed before applying the edge", () => {
		const textarea = document.body.appendChild(
			document.createElement("textarea"),
		);
		const calls: string[] = [];
		textarea.addEventListener("blur", () => calls.push("save"));
		textarea.focus();
		const { subItems, updateNodeData } = setup("a");
		updateNodeData.mockImplementation(() => calls.push("edge"));

		subItems[1].onClick!();

		expect(calls).toEqual(["save", "edge"]);
		textarea.remove();
	});
});
