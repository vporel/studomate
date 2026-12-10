/**
 * @jest-environment jsdom
 */
import { Dialect } from "@/expression-language/dialect.enum";
import CommandsStack from "@/schemas/commands/commands-stack.schema";
import ConnectionBuilder from "@/schemas/grafcet/builders/connection.builder";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import StepBuilder from "@/schemas/grafcet/builders/step.builder";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import { StepData } from "@/schemas/grafcet/step.schema";
import { GrafcetNodeType } from "@/ui/components/grafcet/flow/grafcet-nodes-definitions";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import {
	createClipboardStore,
	type ClipboardEntry,
} from "@/ui/stores/shared/clipboard.store";
import { createGrafcetStore } from "../grafcet.store";

const clipboard = createClipboardStore();
const clearClipboard = () => clipboard.getState().clear();
const setClipboardEntry = (entry: ClipboardEntry) =>
	clipboard.getState().setEntry(entry);

/**
 * Instance React Flow minimale : `pasteElements` n'a besoin que de ces deux méthodes.
 * Sans elle, le collage renvoie `{ addedNodes: [], addedEdges: [] }` sans rien faire.
 */
function fakeRfInstance() {
	return {
		screenToFlowPosition: (p: { x: number; y: number }) => p,
		getNodesBounds: (nodes: { position: { x: number; y: number } }[]) => {
			const xs = nodes.map((n) => n.position.x);
			const ys = nodes.map((n) => n.position.y);
			return { x: Math.min(...xs), y: Math.min(...ys), width: 40, height: 40 };
		},
	} as any;
}

function buildStore() {
	const grafcet = new GrafcetBuilder()
		.id("g1")
		.addStep(
			new StepBuilder().id("step-1").number(1).initial().position(0, 0).build(),
		)
		.build();
	const store = createGrafcetStore(
		grafcet,
		new CommandsStack<Grafcet>(100),
		() => Dialect.FR,
		clipboard,
	);
	store.getState().viewManager.rfInstance = fakeRfInstance();
	return store;
}

function selectStep(store: ReturnType<typeof buildStore>) {
	store.setState((state) => ({
		nodes: state.nodes.map((n) => ({
			...n,
			selected: n.id === "step-1",
		})) as GrafcetNodeType[],
	}));
}

describe("GrafcetCopyCutPasteManager", () => {
	beforeEach(() => clearClipboard());

	describe("copySelectedElements / pasteElements", () => {
		it("ne colle rien si le presse-papiers est vide", () => {
			const store = buildStore();

			const result = store.getState().copyCutPasteManager.pasteElements();

			expect(result.addedNodes).toHaveLength(0);
		});

		it("colle une copie du nœud sélectionné avec un nouvel identifiant", () => {
			const store = buildStore();
			selectStep(store);
			store.getState().copyCutPasteManager.copySelectedElements();

			const { addedNodes } = store
				.getState()
				.copyCutPasteManager.pasteElements();

			expect(addedNodes).toHaveLength(1);
			expect(addedNodes[0].id).not.toBe("step-1");
		});

		it("ajoute réellement le nœud collé au store", () => {
			const store = buildStore();
			selectStep(store);
			store.getState().copyCutPasteManager.copySelectedElements();

			const { addedNodes } = store
				.getState()
				.copyCutPasteManager.pasteElements();

			expect(
				store.getState().nodes.some((n) => n.id === addedNodes[0].id),
			).toBe(true);
		});

		it("keeps a pasted initial step initial", () => {
			const store = buildStore();
			selectStep(store); // step-1 is initial
			store.getState().copyCutPasteManager.copySelectedElements();

			const { addedNodes } = store
				.getState()
				.copyCutPasteManager.pasteElements();

			expect((addedNodes[0].data as StepData).initial).toBe(true);
			expect(store.getState().grafcet.getInitialSteps()).toHaveLength(2);
		});

		it("pastes an entry step as an ordinary, deletable step", () => {
			const store = createGrafcetStore(
				new GrafcetBuilder()
					.id("g1")
					.addStep(
						new StepBuilder()
							.id("step-1")
							.macroRole("entry")
							.position(0, 0)
							.build(),
					)
					.build(),
				new CommandsStack<Grafcet>(100),
				() => Dialect.FR,
				clipboard,
			);
			store.getState().viewManager.rfInstance = fakeRfInstance();
			selectStep(store);
			store.getState().copyCutPasteManager.copySelectedElements();

			const { addedNodes } = store
				.getState()
				.copyCutPasteManager.pasteElements();

			expect((addedNodes[0].data as StepData).macroRole).toBeUndefined();
			expect(addedNodes[0].deletable).toBeUndefined();
			expect(
				store.getState().grafcet.steps[addedNodes[0].id].data.macroRole,
			).toBeUndefined();
			expect(store.getState().grafcet.steps["step-1"].data.macroRole).toBe(
				"entry",
			);
		});

		it("attribue à l'étape collée un numéro différent de l'original", () => {
			const store = buildStore();
			selectStep(store);
			store.getState().copyCutPasteManager.copySelectedElements();

			const { addedNodes } = store
				.getState()
				.copyCutPasteManager.pasteElements();

			expect((addedNodes[0].data as StepData).number).not.toBe(1);
		});

		it("ne modifie pas l'élément original", () => {
			const store = buildStore();
			selectStep(store);
			store.getState().copyCutPasteManager.copySelectedElements();

			store.getState().copyCutPasteManager.pasteElements();

			const original = store.getState().nodes.find((n) => n.id === "step-1")!;
			expect((original.data as StepData).number).toBe(1);
			expect((original.data as StepData).initial).toBe(true);
		});

		it("ne colle rien si rien n'est sélectionné", () => {
			const store = buildStore();

			store.getState().copyCutPasteManager.copySelectedElements();
			const { addedNodes } = store
				.getState()
				.copyCutPasteManager.pasteElements();

			expect(addedNodes).toHaveLength(0);
		});
	});

	describe("collage réel avec connexions", () => {
		function buildStoreWithConnectedSteps() {
			const connection = new ConnectionBuilder()
				.id("e1")
				.source("step", "step-1", "source:successor")
				.target("step", "step-2", "target:predecessor")
				.data([
					[0, 0],
					[0, 100],
				])
				.build();
			const grafcet = new GrafcetBuilder()
				.id("g1")
				.addStep(
					new StepBuilder()
						.id("step-1")
						.number(1)
						.initial()
						.position(0, 0)
						.build(),
				)
				.addStep(
					new StepBuilder().id("step-2").number(2).position(0, 100).build(),
				)
				.addConnection(connection)
				.build();
			const store = createGrafcetStore(
				grafcet,
				new CommandsStack<Grafcet>(100),
				() => Dialect.FR,
			);
			store.getState().viewManager.rfInstance = fakeRfInstance();
			return store;
		}

		it("recrée avec de nouveaux ids une connexion interne à la sélection copiée", () => {
			const store = buildStoreWithConnectedSteps();
			const { nodes, edges } = store.getState();
			store.getState().copyCutPasteManager.copyElements(nodes, edges);

			const { addedNodes, addedEdges } = store
				.getState()
				.copyCutPasteManager.pasteElements();

			expect(addedEdges).toHaveLength(1);
			expect(addedEdges[0].id).not.toBe("e1");
			const newIds = addedNodes.map((n) => n.id);
			expect(newIds).toContain(addedEdges[0].source);
			expect(newIds).toContain(addedEdges[0].target);
		});

		it("ne recrée pas une connexion dont l'autre extrémité n'a pas été copiée", () => {
			const store = buildStoreWithConnectedSteps();
			const { nodes, edges } = store.getState();
			const step1Only = nodes.filter((n) => n.id === "step-1");
			// Presse-papiers volontairement incohérent : l'arête référence step-2, non copié.
			store.getState().copyCutPasteManager.copyElements(step1Only, edges);

			const { addedEdges } = store
				.getState()
				.copyCutPasteManager.pasteElements();

			expect(addedEdges).toHaveLength(0);
		});

		it("attribue des numéros distincts à plusieurs étapes collées, à la suite du maximum existant", () => {
			const store = buildStoreWithConnectedSteps();
			const { nodes, edges } = store.getState();
			const originalNumbers = nodes.map((n) => (n.data as StepData).number);
			store.getState().copyCutPasteManager.copyElements(nodes, edges);

			const { addedNodes } = store
				.getState()
				.copyCutPasteManager.pasteElements();

			const pastedNumbers = addedNodes.map((n) => (n.data as StepData).number);
			expect(new Set(pastedNumbers).size).toBe(pastedNumbers.length);
			pastedNumbers.forEach((n) => expect(originalNumbers).not.toContain(n));
			const max = Math.max(...(originalNumbers as number[]));
			expect([...(pastedNumbers as number[])].sort((a, b) => a - b)).toEqual(
				pastedNumbers.map((_, i) => max + 1 + i),
			);
		});

		describe("placement du groupe collé", () => {
			/** Instance dont la boîte englobante vient des tailles réelles des nœuds. */
			function sizedRfInstance() {
				return {
					screenToFlowPosition: (p: { x: number; y: number }) => p,
					getNodesBounds: (
						nodes: {
							position: { x: number; y: number };
							width?: number;
							height?: number;
						}[],
					) => {
						const x = Math.min(...nodes.map((n) => n.position.x));
						const y = Math.min(...nodes.map((n) => n.position.y));
						const right = Math.max(
							...nodes.map((n) => n.position.x + (n.width ?? 0)),
						);
						const bottom = Math.max(
							...nodes.map((n) => n.position.y + (n.height ?? 0)),
						);
						return { x, y, width: right - x, height: bottom - y };
					},
				} as any;
			}

			/** step-1 (40x40) en (0,0), step-2 (100x60) en (0,100), coude à (20, 70). */
			function buildSizedStore() {
				const store = buildStoreWithConnectedSteps();
				store.getState().viewManager.rfInstance = sizedRfInstance();
				store.setState((state) => ({
					nodes: state.nodes.map((n) => ({
						...n,
						width: n.id === "step-1" ? 40 : 100,
						height: n.id === "step-1" ? 40 : 60,
					})) as GrafcetNodeType[],
					edges: state.edges.map((e) => ({
						...e,
						data: { ...e.data, points: [[20, 70]] },
					})) as typeof state.edges,
				}));
				const { nodes, edges } = store.getState();
				store.getState().copyCutPasteManager.copyElements(nodes, edges);
				return store;
			}

			const pastedPosition = (
				result: { addedNodes: GrafcetNodeType[] },
				number: number,
			) =>
				result.addedNodes.find((n) => (n.data as StepData).number === number)!
					.position;

			it("centre le groupe sur le pointeur sans déformer ses écarts relatifs", () => {
				const store = buildSizedStore();

				const result = store
					.getState()
					.copyCutPasteManager.pasteElements({ x: 500, y: 500 });

				//Boîte englobante : 100 x 160 centrée sur (500, 500) => coin en (450, 420)
				expect(pastedPosition(result, 3)).toEqual({ x: 450, y: 420 });
				expect(pastedPosition(result, 4)).toEqual({ x: 450, y: 520 });
			});

			it("fait suivre aux coudes le décalage de leur groupe", () => {
				const store = buildSizedStore();

				const result = store
					.getState()
					.copyCutPasteManager.pasteElements({ x: 500, y: 500 });

				expect(result.addedEdges[0].data?.points).toEqual([[470, 490]]);
			});

			it("centre un nœud seul sur le pointeur", () => {
				const store = buildSizedStore();
				const { nodes } = store.getState();
				store.getState().copyCutPasteManager.copyElements(
					nodes.filter((n) => n.id === "step-1"),
					[],
				);

				const result = store
					.getState()
					.copyCutPasteManager.pasteElements({ x: 500, y: 500 });

				expect(pastedPosition(result, 3)).toEqual({ x: 480, y: 480 });
			});

			it.each([
				["en haut à gauche", { x: 5, y: 5 }, { x: 0, y: 0 }],
				["en bas à droite", { x: 790, y: 1120 }, { x: 694, y: 963 }],
			])(
				"garde le groupe dans la page quand le pointeur est %s",
				(_label, mouse, expectedCorner) => {
					const store = buildSizedStore();

					const result = store
						.getState()
						.copyCutPasteManager.pasteElements(mouse);

					expect(pastedPosition(result, 3)).toEqual(expectedCorner);
					expect(pastedPosition(result, 4)).toEqual({
						x: expectedCorner.x,
						y: expectedCorner.y + 100,
					});
				},
			);

			it("keeps the group inside an enlarged page, beyond the A4 limits", () => {
				const store = buildSizedStore();
				store.getState().grafcet.setPageSize({ width: 1000, height: 1400 });

				const result = store
					.getState()
					.copyCutPasteManager.pasteElements({ x: 990, y: 1390 });

				//Bounding box 100 x 160, kept within 1000 x 1400
				expect(pastedPosition(result, 3)).toEqual({ x: 900, y: 1240 });
				expect(pastedPosition(result, 4)).toEqual({ x: 900, y: 1340 });
			});

			it("sans souris, décale tout le groupe de 10 sans retrancher la moitié des tailles", () => {
				const store = buildSizedStore();

				const result = store.getState().copyCutPasteManager.pasteElements();

				expect(pastedPosition(result, 3)).toEqual({ x: 10, y: 10 });
				expect(pastedPosition(result, 4)).toEqual({ x: 10, y: 110 });
				expect(result.addedEdges[0].data?.points).toEqual([[30, 80]]);
			});

			it("sans souris, un second collage se décale encore de 10", () => {
				const store = buildSizedStore();
				store.getState().copyCutPasteManager.pasteElements();

				const result = store.getState().copyCutPasteManager.pasteElements();

				expect(pastedPosition(result, 5)).toEqual({ x: 20, y: 20 });
				expect(pastedPosition(result, 6)).toEqual({ x: 20, y: 120 });
			});

			it("avec la souris hors de la page, retombe sur le décalage de 10", () => {
				const store = buildSizedStore();

				const result = store
					.getState()
					.copyCutPasteManager.pasteElements({ x: -50, y: 300 });

				expect(pastedPosition(result, 3)).toEqual({ x: 10, y: 10 });
			});
		});
	});

	describe("pasting a macro-step", () => {
		const expansion = (id: string, macros?: Record<string, string>) =>
			buildMacroGrafcet({ id, macroNumber: 1, macros, transitions: [] });

		/** A grafcet store whose project programs follow its content. */
		function buildMacroStore(grafcet: Grafcet, others: Grafcet[]) {
			const macroExpansions = {
				create: jest.fn(() => "created"),
				duplicate: jest.fn((): string | null => "copy"),
				setMacroNumber: jest.fn(),
				followStepNumberChanges: jest.fn(),
				getPrograms: () =>
					Object.fromEntries(
						[...others, store.getState().grafcet].map((g) => [g.id, g]),
					),
			};
			const store = createGrafcetStore(
				grafcet,
				new CommandsStack<Grafcet>(100),
				() => Dialect.FR,
				clipboard,
				macroExpansions,
			);
			store.getState().viewManager.rfInstance = fakeRfInstance();
			return { store, macroExpansions };
		}

		const mainWithMacro = () =>
			buildMacroGrafcet({
				id: "main",
				macros: { m: "exp" },
				transitions: [],
			});

		const selectAll = (store: ReturnType<typeof buildStore>) =>
			store.setState((state) => ({
				nodes: state.nodes.map((n) => ({
					...n,
					selected: true,
				})) as GrafcetNodeType[],
			}));

		const pastedExpansionIds = (store: ReturnType<typeof buildStore>) =>
			store
				.getState()
				.copyCutPasteManager.pasteElements()
				.addedNodes.map((n) => (n.data as { expansionId: string }).expansionId);

		it("links a cut then pasted macro-step back to its expansion", () => {
			const { store, macroExpansions } = buildMacroStore(mainWithMacro(), [
				expansion("exp"),
			]);
			selectAll(store);
			store.getState().copyCutPasteManager.cutSelectedElements();

			expect(pastedExpansionIds(store)).toEqual(["exp"]);
			expect(macroExpansions.duplicate).not.toHaveBeenCalled();
		});

		it("duplicates the expansion when the copied macro-step is still there", () => {
			const { store, macroExpansions } = buildMacroStore(mainWithMacro(), [
				expansion("exp"),
			]);
			selectAll(store);
			store.getState().copyCutPasteManager.copySelectedElements();

			expect(pastedExpansionIds(store)).toEqual(["copy"]);
			expect(macroExpansions.duplicate).toHaveBeenCalledWith("exp");
		});

		it("duplicates the expansion on a second paste after a cut", () => {
			const { store } = buildMacroStore(mainWithMacro(), [expansion("exp")]);
			selectAll(store);
			store.getState().copyCutPasteManager.cutSelectedElements();
			pastedExpansionIds(store);

			expect(pastedExpansionIds(store)).toEqual(["copy"]);
		});

		it.each([
			["its own expansion", "exp"],
			["an expansion nested in it", "nested"],
		])(
			"duplicates rather than creating a cycle when pasted into %s",
			(_label, targetId) => {
				const outer = expansion("exp", { inner: "nested" });
				const nested = expansion("nested");
				const target = targetId === "exp" ? outer : nested;
				const { store } = buildMacroStore(
					target,
					[outer, nested].filter((g) => g !== target),
				);
				store.getState().copyCutPasteManager.copyElements(
					[
						{
							id: "cut-macro",
							type: "macro-step",
							position: { x: 400, y: 400 },
							data: { expansionId: "exp" },
						} as GrafcetNodeType,
					],
					[],
				);

				expect(pastedExpansionIds(store)).toEqual(["copy"]);
			},
		);

		it("creates an expansion when the copied one no longer exists", () => {
			const { store, macroExpansions } = buildMacroStore(mainWithMacro(), []);
			macroExpansions.duplicate.mockReturnValue(null);
			selectAll(store);
			store.getState().copyCutPasteManager.cutSelectedElements();

			expect(pastedExpansionIds(store)).toEqual(["created"]);
		});

		it("numbers pasted steps around those of an expansion copied by the same paste", () => {
			const programs: Record<string, Grafcet> = {};
			const { store, macroExpansions } = buildMacroStore(
				buildMacroGrafcet({ id: "main", transitions: [] }),
				[],
			);
			macroExpansions.getPrograms = () => programs;
			macroExpansions.duplicate.mockImplementation(() => {
				programs.copy = buildMacroGrafcet({
					id: "copy",
					macroNumber: 2,
					transitions: [["0", "VRAI", "1"]],
				});
				return "copy";
			});
			store.getState().copyCutPasteManager.copyElements(
				[
					{
						id: "s",
						type: "step",
						position: { x: 100, y: 100 },
						data: { number: 5 },
					} as GrafcetNodeType,
					{
						id: "m",
						type: "macro-step",
						position: { x: 100, y: 300 },
						data: { expansionId: "gone" },
					} as GrafcetNodeType,
				],
				[],
			);

			const { addedNodes } = store
				.getState()
				.copyCutPasteManager.pasteElements();

			expect((addedNodes[0].data as StepData).number).toBe(2);
		});

		it("never links two pasted macro-steps to the same expansion", () => {
			const { store } = buildMacroStore(
				buildMacroGrafcet({ id: "main", transitions: [] }),
				[expansion("exp")],
			);
			const node = (id: string, y: number) =>
				({
					id,
					type: "macro-step",
					position: { x: 400, y },
					data: { expansionId: "exp" },
				}) as GrafcetNodeType;
			store
				.getState()
				.copyCutPasteManager.copyElements([node("a", 100), node("b", 300)], []);

			expect(pastedExpansionIds(store)).toEqual(["exp", "copy"]);
		});
	});

	describe("presse-papiers partagé entre pages", () => {
		it("colle dans un autre grafcet ce qui a été copié dans le premier", () => {
			const storeA = buildStore();
			selectStep(storeA);
			storeA.getState().copyCutPasteManager.copySelectedElements();

			const grafcetB = new GrafcetBuilder().id("g2").build();
			const storeB = createGrafcetStore(
				grafcetB,
				new CommandsStack<Grafcet>(100),
				() => Dialect.FR,
				clipboard,
			);
			storeB.getState().viewManager.rfInstance = fakeRfInstance();

			const { addedNodes } = storeB
				.getState()
				.copyCutPasteManager.pasteElements();

			expect(addedNodes).toHaveLength(1);
			expect(
				storeB.getState().nodes.some((n) => n.id === addedNodes[0].id),
			).toBe(true);
			expect(storeA.getState().nodes).toHaveLength(1);
		});

		it("ne colle rien si le presse-papiers vient d'un autre type de page", () => {
			const store = buildStore();
			setClipboardEntry({
				scope: "ladder",
				data: { elements: [], connections: [] },
			});

			const { addedNodes } = store
				.getState()
				.copyCutPasteManager.pasteElements();

			expect(addedNodes).toHaveLength(0);
		});

		it("ne colle rien après vidage du presse-papiers (changement de projet)", () => {
			const store = buildStore();
			selectStep(store);
			store.getState().copyCutPasteManager.copySelectedElements();

			clearClipboard();
			const { addedNodes } = store
				.getState()
				.copyCutPasteManager.pasteElements();

			expect(addedNodes).toHaveLength(0);
		});
	});

	describe("cutSelectedElements", () => {
		it("copie puis retire les éléments sélectionnés du grafcet", () => {
			const store = buildStore();
			selectStep(store);

			store.getState().copyCutPasteManager.cutSelectedElements();

			expect(store.getState().nodes.some((n) => n.id === "step-1")).toBe(false);
			const { addedNodes } = store
				.getState()
				.copyCutPasteManager.pasteElements();
			expect(addedNodes).toHaveLength(1);
		});

		it("ne fait rien quand rien n'est sélectionné", () => {
			const store = buildStore();

			store.getState().copyCutPasteManager.cutSelectedElements();

			expect(store.getState().nodes).toHaveLength(1);
			const { addedNodes } = store
				.getState()
				.copyCutPasteManager.pasteElements();
			expect(addedNodes).toHaveLength(0);
		});
	});
});
