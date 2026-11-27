import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import { identityT } from "@tests/utils/i18n";
import macroStepContextMenuItems from "./macro-step-context-menu-items";

const main = buildMacroGrafcet({
	id: "main",
	macros: { m: "linked" },
	transitions: [],
});
const linked = buildMacroGrafcet({
	id: "linked",
	macroNumber: 1,
	transitions: [],
});
const orphan = buildMacroGrafcet({
	id: "orphan",
	macroNumber: 2,
	transitions: [],
});
const programs = { main, linked, orphan };

function setup({ canEdit = true, expansionId = "linked" } = {}) {
	const workflowManager = { updateNodeData: jest.fn() };
	const openExpansion = jest.fn();
	const [items] = macroStepContextMenuItems(
		{ id: "main-m", type: "macro-step", data: { expansionId } } as any,
		identityT,
		{
			canEdit,
			grafcet: main,
			programs,
			workflowManager: workflowManager as any,
			openExpansion,
		},
	);
	return { items, workflowManager, openExpansion };
}

describe("macroStepContextMenuItems", () => {
	it("opens the expansion", () => {
		const { items, openExpansion } = setup();

		items[0].onClick!();

		expect(openExpansion).toHaveBeenCalledWith("linked");
	});

	it("cannot open a missing expansion", () => {
		expect(setup({ expansionId: "gone" }).items[0].disabled).toBe(true);
	});

	it("links the macro-step to one of the orphan expansions", () => {
		const { items, workflowManager } = setup();
		const subItems = items[1].subItems!;

		(subItems[0] as { onClick: () => void }).onClick();

		expect(subItems).toHaveLength(1);
		expect(workflowManager.updateNodeData).toHaveBeenCalledWith("main-m", {
			expansionId: "orphan",
		});
	});

	it("only offers to open the expansion of a project that cannot be edited", () => {
		expect(setup({ canEdit: false }).items.map((i) => i.label)).toEqual([
			"openExpansion",
		]);
	});
});
