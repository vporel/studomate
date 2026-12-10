import { identityT } from "@tests/utils/i18n";
import defaultContextMenuItems from "./default-context-menu-items";

const fakeCopyCutPasteManager = () =>
	({
		copySelectedElements: jest.fn(),
		cutSelectedElements: jest.fn(),
	}) as any;

describe("defaultContextMenuItems", () => {
	it("délègue Copier / Couper au gestionnaire copier-coller", () => {
		const workflowManager = {
			deleteEdges: jest.fn(),
			deleteNodes: jest.fn(),
		} as any;
		const ccp = fakeCopyCutPasteManager();

		const [[copyItem, cutItem]] = defaultContextMenuItems(
			{ type: "step", id: "step-1", data: {} } as any,
			workflowManager,
			ccp,
			identityT,
		);
		copyItem.onClick!();
		cutItem.onClick!();

		expect(ccp.copySelectedElements).toHaveBeenCalled();
		expect(ccp.cutSelectedElements).toHaveBeenCalled();
	});

	it("supprime une arête (connexion) via deleteEdges", () => {
		const workflowManager = {
			deleteEdges: jest.fn(),
			deleteNodes: jest.fn(),
		} as any;
		const element = { type: "grafcet-connection", id: "e1" } as any;

		const [, [deleteItem]] = defaultContextMenuItems(
			element,
			workflowManager,
			fakeCopyCutPasteManager(),
			identityT,
		);
		deleteItem.onClick!();

		expect(workflowManager.deleteEdges).toHaveBeenCalledWith(["e1"]);
		expect(workflowManager.deleteNodes).not.toHaveBeenCalled();
	});

	it("supprime un nœud (élément du grafcet) via deleteNodes", () => {
		const workflowManager = {
			deleteEdges: jest.fn(),
			deleteNodes: jest.fn(),
		} as any;
		const element = { type: "step", id: "step-1", data: {} } as any;

		const [, [deleteItem]] = defaultContextMenuItems(
			element,
			workflowManager,
			fakeCopyCutPasteManager(),
			identityT,
		);
		deleteItem.onClick!();

		expect(workflowManager.deleteNodes).toHaveBeenCalledWith(["step-1"]);
		expect(workflowManager.deleteEdges).not.toHaveBeenCalled();
	});

	it("ne supprime rien pour un type d'élément inconnu", () => {
		const workflowManager = {
			deleteEdges: jest.fn(),
			deleteNodes: jest.fn(),
		} as any;
		const element = { type: "unknown-type", id: "x1" } as any;

		const [, [deleteItem]] = defaultContextMenuItems(
			element,
			workflowManager,
			fakeCopyCutPasteManager(),
			identityT,
		);
		deleteItem.onClick!();

		expect(workflowManager.deleteNodes).not.toHaveBeenCalled();
		expect(workflowManager.deleteEdges).not.toHaveBeenCalled();
	});

	it("ne propose que la copie pour l'entrée ou la sortie d'une expansion", () => {
		const [[copyItem, cutItem], [deleteItem]] = defaultContextMenuItems(
			{ type: "step", id: "e", data: { macroRole: "entry" } } as any,
			{} as any,
			fakeCopyCutPasteManager(),
			identityT,
		);

		expect(copyItem.disabled).toBeFalsy();
		expect(cutItem.disabled).toBe(true);
		expect(deleteItem.disabled).toBe(true);
	});
});
