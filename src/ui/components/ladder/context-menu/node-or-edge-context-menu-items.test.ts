import { identityT } from "@tests/utils/i18n";
import { LADDER_CONNECTION_EDGE_TYPE } from "@/ui/utils/ladder/ladder-flow-builder";
import type { LadderToolId } from "@/ui/stores/project/editor-tools";
import nodeOrEdgeContextMenuItems from "./node-or-edge-context-menu-items";

const fakeCopyCutPasteManager = () =>
	({
		copySelectedElements: jest.fn(),
		cutSelectedElements: jest.fn(),
	}) as any;

const fakeWorkflowManager = () =>
	({
		setContactType: jest.fn(),
		setCoilType: jest.fn(),
	}) as any;

function itemsFor(
	element: any,
	handleDelete: jest.Mock = jest.fn(),
	workflowManager = fakeWorkflowManager(),
	openCrossReferences: jest.Mock = jest.fn(),
	isToolAvailable: (id: LadderToolId) => boolean = () => true,
	canEdit = true,
) {
	return nodeOrEdgeContextMenuItems(
		element,
		"s1",
		handleDelete,
		fakeCopyCutPasteManager(),
		workflowManager,
		openCrossReferences,
		isToolAvailable,
		canEdit,
		identityT,
	);
}

/** Le groupe « Supprimer » est toujours le dernier. */
function deleteItemFor(element: any, handleDelete: jest.Mock) {
	const groups = itemsFor(element, handleDelete);
	return groups[groups.length - 1][0];
}

describe("nodeOrEdgeContextMenuItems", () => {
	it("supprime une arête via handleDelete({ edges: [...] })", () => {
		const handleDelete = jest.fn();
		const edge = { id: "e1", type: LADDER_CONNECTION_EDGE_TYPE } as any;

		deleteItemFor(edge, handleDelete).onClick!();

		expect(handleDelete).toHaveBeenCalledWith({
			nodes: [],
			edges: [{ id: "e1" }],
		});
	});

	it("supprime un nœud via handleDelete({ nodes: [...] })", () => {
		const handleDelete = jest.fn();
		const node = {
			id: "contact-1",
			type: "contact",
			data: { type: "NO" },
		} as any;

		deleteItemFor(node, handleDelete).onClick!();

		expect(handleDelete).toHaveBeenCalledWith({
			nodes: [{ id: "contact-1" }],
			edges: [],
		});
	});

	it("ne supprime rien pour l'élément 'pane'", () => {
		const handleDelete = jest.fn();

		deleteItemFor({ type: "pane" } as any, handleDelete).onClick!();

		expect(handleDelete).not.toHaveBeenCalled();
	});

	it("délègue Copier / Couper au gestionnaire copier-coller", () => {
		const ccp = fakeCopyCutPasteManager();
		const [[copyItem, cutItem]] = nodeOrEdgeContextMenuItems(
			{ id: "e1", type: LADDER_CONNECTION_EDGE_TYPE } as any,
			"s1",
			jest.fn(),
			ccp,
			fakeWorkflowManager(),
			jest.fn(),
			() => true,
			true,
			identityT,
		);

		copyItem.onClick!();
		cutItem.onClick!();

		expect(ccp.copySelectedElements).toHaveBeenCalled();
		expect(ccp.cutSelectedElements).toHaveBeenCalled();
	});

	describe("sous-menu Type (contact)", () => {
		it("propose les 4 types, coche le type courant", () => {
			const node = {
				id: "contact-1",
				type: "contact",
				data: { type: "NF" },
			} as any;

			const typeItem = itemsFor(node)
				.flat()
				.find((item) => item.label === "type")!;

			expect(typeItem.subItems).toHaveLength(4);
			const checked = typeItem.subItems!.filter(
				(sub) => "checked" in sub && sub.checked,
			);
			expect(checked).toHaveLength(1);
			expect((checked[0] as any).label).toContain("NF");
		});

		it("change le type du contact via workflowManager.setContactType", () => {
			const workflowManager = fakeWorkflowManager();
			const node = {
				id: "contact-1",
				type: "contact",
				data: { type: "NO" },
			} as any;

			const typeItem = itemsFor(node, jest.fn(), workflowManager)
				.flat()
				.find((item) => item.label === "type")!;
			const toNF = typeItem.subItems!.find(
				(sub) => "label" in sub && sub.label.includes("NF"),
			) as any;
			toNF.onClick();

			expect(workflowManager.setContactType).toHaveBeenCalledWith(
				"s1",
				"contact-1",
				"NF",
			);
		});

		it("n'ajoute pas de sous-menu Type pour une arête", () => {
			const edge = { id: "e1", type: LADDER_CONNECTION_EDGE_TYPE } as any;

			const hasType = itemsFor(edge)
				.flat()
				.some((item) => item.label === "type");

			expect(hasType).toBe(false);
		});
	});

	describe("Références croisées", () => {
		it.each([
			["contact", { type: "NO", variable: "Dcy" }],
			["coil", { type: "normal", variable: "Moteur" }],
		])("ouvre le panneau sur la variable du %s", (type, data) => {
			const openCrossReferences = jest.fn();
			const node = { id: `${type}-1`, type, data } as any;

			const item = itemsFor(
				node,
				jest.fn(),
				fakeWorkflowManager(),
				openCrossReferences,
			)
				.flat()
				.find((i) => i.label === "crossReferences")!;
			item.onClick!();

			expect(openCrossReferences).toHaveBeenCalledWith(data.variable, true);
		});

		it.each([
			["contact", { type: "NO", variable: "" }, true],
			["coil", { type: "normal", variable: "" }, true],
			["contact", { type: "NO", variable: "Dcy" }, false],
		])(
			"%s %j : désactivé = %s selon que le mnémonique est vide",
			(type, data, disabled) => {
				const item = itemsFor({ id: "n1", type, data } as any)
					.flat()
					.find((i) => i.label === "crossReferences");

				expect(item).toMatchObject({ disabled });
			},
		);

		it("place « Références croisées » dans son propre groupe, juste après « Type »", () => {
			const groups = itemsFor({
				id: "contact-1",
				type: "contact",
				data: { type: "NO", variable: "Dcy" },
			} as any);
			const typeGroupIndex = groups.findIndex((g) =>
				g.some((i) => i.label === "type"),
			);
			const xrefGroup = groups[typeGroupIndex + 1];
			expect(xrefGroup).toHaveLength(1);
			expect(xrefGroup[0].label).toBe("crossReferences");
		});

		it("n'apparaît pas pour une arête", () => {
			const has = itemsFor({
				id: "e1",
				type: LADDER_CONNECTION_EDGE_TYPE,
			} as any)
				.flat()
				.some((i) => i.label === "crossReferences");
			expect(has).toBe(false);
		});
	});

	describe("sous-menu Type (bobine)", () => {
		it("propose les 6 types, coche le type courant", () => {
			const node = {
				id: "coil-1",
				type: "coil",
				data: { type: "set" },
			} as any;

			const typeItem = itemsFor(node)
				.flat()
				.find((item) => item.label === "type")!;

			expect(typeItem.subItems).toHaveLength(6);
			const checked = typeItem.subItems!.filter(
				(sub) => "checked" in sub && sub.checked,
			);
			expect(checked).toHaveLength(1);
			expect((checked[0] as any).label).toContain("Set");
		});

		it("change le type de la bobine via workflowManager.setCoilType", () => {
			const workflowManager = fakeWorkflowManager();
			const node = {
				id: "coil-1",
				type: "coil",
				data: { type: "normal" },
			} as any;

			const typeItem = itemsFor(node, jest.fn(), workflowManager)
				.flat()
				.find((item) => item.label === "type")!;
			const toReset = typeItem.subItems!.find(
				(sub) => "label" in sub && sub.label.includes("Reset"),
			) as any;
			toReset.onClick();

			expect(workflowManager.setCoilType).toHaveBeenCalledWith(
				"s1",
				"coil-1",
				"reset",
			);
		});
	});

	describe("restriction des outils", () => {
		const only =
			(...ids: LadderToolId[]) =>
			(id: LadderToolId) =>
				ids.includes(id);
		const typeLabels = (node: any, isToolAvailable: any) =>
			(
				itemsFor(
					node,
					jest.fn(),
					fakeWorkflowManager(),
					jest.fn(),
					isToolAvailable,
				)
					.flat()
					.find((item) => item.label === "type")!.subItems as any[]
			).map((sub) => sub.label);

		it("ne propose pour un contact que les types autorisés", () => {
			const node = { id: "c1", type: "contact", data: { type: "NO" } };

			expect(typeLabels(node, only("contact-NO", "contact-NF"))).toEqual([
				"contactNO",
				"contactNF",
			]);
		});

		it("ne propose pour une bobine que les types autorisés", () => {
			const node = { id: "k1", type: "coil", data: { type: "normal" } };

			expect(typeLabels(node, only("coil-normal"))).toEqual(["coilNormal"]);
		});

		it("garde le type courant, coché, même s'il n'est plus autorisé", () => {
			const node = { id: "c1", type: "contact", data: { type: "P" } };

			const subs = itemsFor(
				node,
				jest.fn(),
				fakeWorkflowManager(),
				jest.fn(),
				only("contact-NO"),
			)
				.flat()
				.find((item) => item.label === "type")!.subItems as any[];

			expect(subs.map((s) => s.label)).toEqual(["contactNO", "contactP"]);
			expect(subs.find((s) => s.checked).label).toBe("contactP");
		});
	});

	describe("références croisées d'un bloc", () => {
		const block = (blockType: string, params: object) =>
			({ id: "b1", type: "block", data: { blockType, params } }) as any;
		const crossReferenceItem = (element: any, open: jest.Mock) =>
			itemsFor(element, jest.fn(), fakeWorkflowManager(), open)
				.flat()
				.find((item) => item.label === "crossReferences");

		it("filtre sur `Nom.` pour un timer, sans attraper Nom10", () => {
			const open = jest.fn();
			const item = crossReferenceItem(
				block("timer", { name: "Tempo1", timerType: "TON", pt: "T#1s" }),
				open,
			);

			item!.onClick!();

			expect(open).toHaveBeenCalledWith("Tempo1.", false);
		});

		it("filtre sur `Nom.` pour un compteur", () => {
			const open = jest.fn();
			crossReferenceItem(
				block("counter", { name: "Cpt", counterType: "CTU", control: "R", pv: "5" }),
				open,
			)!.onClick!();

			expect(open).toHaveBeenCalledWith("Cpt.", false);
		});

		it("le propose désactivé pour un timer au nom invalide", () => {
			const open = jest.fn();
			const item = crossReferenceItem(
				block("timer", { name: "", timerType: "TON", pt: "T#1s" }),
				open,
			);

			expect(item).toMatchObject({ disabled: true });
		});

		it("l'active pour un nom valide", () => {
			const item = crossReferenceItem(
				block("timer", { name: "Tempo1", timerType: "TON", pt: "T#1s" }),
				jest.fn(),
			);

			expect(item).toMatchObject({ disabled: false });
		});

		it("n'en propose pas pour un bloc sans variables exposées", () => {
			expect(
				crossReferenceItem(
					block("compare", { in1: "", in2: "", operator: "=" }),
					jest.fn(),
				),
			).toBeUndefined();
		});
	});

	describe("en lecture seule (simulation, projet partagé)", () => {
		const readOnlyItems = (element: any, open: jest.Mock | null = jest.fn()) =>
			nodeOrEdgeContextMenuItems(
				element,
				"s1",
				jest.fn(),
				fakeCopyCutPasteManager(),
				fakeWorkflowManager(),
				open,
				() => true,
				false,
				identityT,
			);

		it("ne propose que « Références croisées » pour un contact, une bobine ou un bloc exposant des variables", () => {
			const timer = {
				id: "b1",
				type: "block",
				data: {
					blockType: "timer",
					params: { name: "Tempo1", timerType: "TON", pt: "T#1s" },
				},
			};
			for (const element of [
				{ id: "c1", type: "contact", data: { type: "NO", variable: "Dcy" } },
				{ id: "k1", type: "coil", data: { type: "normal", variable: "Moteur" } },
				timer,
			]) {
				const groups = readOnlyItems(element);
				expect(groups).toHaveLength(1);
				expect(groups[0].map((item) => item.label)).toEqual(["crossReferences"]);
			}
		});

		it("n'a aucun menu pour un bloc sans variables propres, une arête, ou sans la capacité", () => {
			expect(
				readOnlyItems({
					id: "b1",
					type: "block",
					data: { blockType: "compare", params: {} },
				}),
			).toEqual([]);
			expect(
				readOnlyItems({ id: "e1", type: LADDER_CONNECTION_EDGE_TYPE }),
			).toEqual([]);
			expect(
				readOnlyItems(
					{ id: "c1", type: "contact", data: { type: "NO", variable: "Dcy" } },
					null,
				),
			).toEqual([]);
		});
	});

	it("n'affiche pas « Références croisées » quand le projet ne le permet pas", () => {
		const groups = nodeOrEdgeContextMenuItems(
			{ id: "c1", type: "contact", data: { type: "NO", variable: "Dcy" } } as any,
			"s1",
			jest.fn(),
			fakeCopyCutPasteManager(),
			fakeWorkflowManager(),
			null,
			() => true,
			true,
			identityT,
		);
		expect(
			groups.flat().some((item) => item.label === "crossReferences"),
		).toBe(false);
	});
});
