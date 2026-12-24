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

function setup({
	canEdit = true,
	expansionId = "linked",
	openCrossReferences = null as jest.Mock | null,
} = {}) {
	const workflowManager = { updateNodeData: jest.fn() };
	const openExpansion = jest.fn();
	const [items, ...otherGroups] = macroStepContextMenuItems(
		{ id: "main-m", type: "macro-step", data: { expansionId } } as any,
		identityT,
		{
			canEdit,
			grafcet: main,
			programs,
			workflowManager: workflowManager as any,
			openExpansion,
			openCrossReferences,
		},
	);
	return { items, otherGroups, workflowManager, openExpansion };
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

	describe("cross-references", () => {
		it("opens the panel on the XM variable of the macro, matched exactly", () => {
			const open = jest.fn();
			const { otherGroups } = setup({ openCrossReferences: open });

			expect(otherGroups).toHaveLength(1);
			(otherGroups[0][0] as { onClick: () => void }).onClick();

			expect(open).toHaveBeenCalledWith("XM1", true);
		});

		it("is offered in a read-only project too", () => {
			const { otherGroups } = setup({
				canEdit: false,
				openCrossReferences: jest.fn(),
			});

			expect(otherGroups[0].map((item) => item.label)).toEqual([
				"crossReferences",
			]);
		});

		it("is disabled without a linked expansion", () => {
			const { otherGroups } = setup({
				expansionId: "gone",
				openCrossReferences: jest.fn(),
			});

			expect(otherGroups[0][0].disabled).toBe(true);
		});

		it("is absent when the project cannot show cross-references", () => {
			expect(setup().otherGroups).toEqual([]);
		});
	});
});
