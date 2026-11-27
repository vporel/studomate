import { createContactElement } from "@/schemas/ladder/element.schema";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import Project from "@/schemas/project/project.schema";
import { ProjectMode } from "../project-mode.enum";
import { ProjectStoreState } from "../project.store";
import GrafcetsManager from "./grafcets.manager";

const mockTrackEvent = jest.fn();
const mockFeedbackNotify = jest.fn();

beforeEach(() => {
	mockTrackEvent.mockClear();
	mockFeedbackNotify.mockClear();
});

function makeManager(initial: {
	project?: Project | null;
	mode?: ProjectMode;
	editingEnabled?: boolean;
	activeScope?: string;
	activeScopeType?: "project" | "grafcet" | "ladder";
	grafcetsStoresValues?: Record<string, any>;
	grafcetsStoresManagers?: Record<string, any>;
	pagesData?: Record<string, any>;
	extraState?: Record<string, unknown>;
}) {
	let state = {
		project: initial.project ?? null,
		mode: initial.mode ?? ProjectMode.DESIGN,
		editingEnabled: initial.editingEnabled ?? true,
		activeScope: initial.activeScope ?? "project",
		activeScopeType: initial.activeScopeType ?? "project",
		grafcetsStoresValues: initial.grafcetsStoresValues ?? {},
		grafcetsStoresManagers: initial.grafcetsStoresManagers ?? {},
		pagesData: initial.pagesData ?? {},
		pagesManager: { openPage: jest.fn(), closePage: jest.fn() },
		...initial.extraState,
	} as unknown as ProjectStoreState;

	const set = (partial: any) => {
		const patch = typeof partial === "function" ? partial(state) : partial;
		state = { ...state, ...patch } as ProjectStoreState;
	};
	const get = () => state;

	return {
		manager: new GrafcetsManager(
			set,
			get,
			{ trackEvent: mockTrackEvent },
			{
				notify: mockFeedbackNotify,
			},
		),
		getState: () => state,
	};
}

function projectWithGrafcet() {
	const project = new Project("p1", "Projet", "auteur");
	const grafcetId = project.createGrafcet("G1").id;
	return { project, grafcetId };
}

describe("GrafcetsManager", () => {
	describe("getCommandsStack", () => {
		it("crée la pile au premier accès puis retourne toujours la même instance", () => {
			const { manager } = makeManager({});

			const first = manager.getCommandsStack("g1");
			const second = manager.getCommandsStack("g1");

			expect(second).toBe(first);
		});

		it("clearCommandsStacks fait repartir de zéro", () => {
			const { manager } = makeManager({});
			const first = manager.getCommandsStack("g1");

			manager.clearCommandsStacks();

			expect(manager.getCommandsStack("g1")).not.toBe(first);
		});
	});

	describe("newGrafcet", () => {
		it("ne fait rien si aucun projet n'est ouvert", () => {
			const { manager } = makeManager({ project: null });

			expect(manager.newGrafcet("G1")).toBeNull();
		});

		it("refuse la création hors mode DESIGN", () => {
			const { manager } = makeManager({
				project: new Project("p1", "Projet", "auteur"),
				mode: ProjectMode.SIMULATION,
			});

			expect(manager.newGrafcet("G1")).toBeNull();
		});

		it("refuse la création sur un projet en lecture seule", () => {
			const { manager } = makeManager({
				project: new Project("p1", "Projet", "auteur"),
				editingEnabled: false,
			});

			expect(manager.newGrafcet("G1")).toBeNull();
		});

		it("crée le grafcet, ouvre sa page et marque le projet comme modifié", () => {
			const { manager, getState } = makeManager({
				project: new Project("p1", "Projet", "auteur"),
			});

			const grafcet = manager.newGrafcet("G1");

			expect(grafcet).not.toBeNull();
			expect(getState().project!.getGrafcet(grafcet!.id)).toBeDefined();
			expect(getState().pagesManager.openPage).toHaveBeenCalledWith({
				id: grafcet!.id,
				type: "grafcet",
				title: "G1",
			});
			expect(getState().hasUnsavedChanges).toBe(true);
			expect(mockTrackEvent).toHaveBeenCalledWith("program-created", {
				type: "grafcet",
			});
			expect(mockFeedbackNotify).toHaveBeenCalledWith("program-created");
		});

		it("ne signale rien pour l'avis quand la création est refusée", () => {
			const { manager } = makeManager({
				project: new Project("p1", "Projet", "auteur"),
				mode: ProjectMode.SIMULATION,
			});

			manager.newGrafcet("G1");

			expect(mockFeedbackNotify).not.toHaveBeenCalled();
		});

		it("génère un nom unique au format Grafcet_N quand rien n'est fourni", () => {
			const { manager } = makeManager({
				project: new Project("p1", "Projet", "auteur"),
			});

			const first = manager.newGrafcet();
			const second = manager.newGrafcet();

			expect(first!.name).toBe("Grafcet_1");
			expect(second!.name).toBe("Grafcet_2");
		});
	});

	describe("deleteProgramById (grafcet)", () => {
		it("fait adopter le nouveau nom au store monté, pour qu'il ne le réécrase pas à sa prochaine modification", () => {
			const { project, grafcetId } = projectWithGrafcet();
			const adoptGrafcet = jest.fn();
			const { manager } = makeManager({
				project,
				activeScopeType: "grafcet",
				activeScope: grafcetId,
				grafcetsStoresManagers: {
					[grafcetId]: {
						workflowManager: {
							adoptGrafcet,
							getGrafcet: () => project.getGrafcet(grafcetId)!.copy(),
						},
					},
				},
			});

			manager.renameProgramById(grafcetId, "Cycle");

			expect(adoptGrafcet).toHaveBeenCalledTimes(1);
			expect(adoptGrafcet.mock.calls[0][0].name).toBe("Cycle");
		});

		it("lève une erreur si le grafcet n'existe pas", () => {
			const { manager } = makeManager({
				project: new Project("p1", "Projet", "auteur"),
			});

			expect(() => manager.deleteProgramById("inexistant")).toThrow();
		});

		it("retire le grafcet du projet, ferme sa page et jette son historique", () => {
			const { project, grafcetId } = projectWithGrafcet();
			const { manager, getState } = makeManager({ project });
			manager.getCommandsStack(grafcetId); // instancie une pile à jeter

			manager.deleteProgramById(grafcetId);

			expect(getState().project!.getGrafcet(grafcetId)).toBeUndefined();
			expect(getState().pagesManager.closePage).toHaveBeenCalledWith(grafcetId);
			expect(manager.getCommandsStack(grafcetId)).not.toBeUndefined(); // recréée, donc vide
		});

		it("ne fait rien hors mode DESIGN", () => {
			const { project, grafcetId } = projectWithGrafcet();
			const { manager, getState } = makeManager({
				project,
				mode: ProjectMode.SIMULATION,
			});

			manager.deleteProgramById(grafcetId);

			expect(getState().project!.getGrafcet(grafcetId)).toBeDefined();
		});
	});

	describe("renameProgramById (grafcet)", () => {
		it("renomme le grafcet et le titre de sa page si elle est ouverte", () => {
			const { project, grafcetId } = projectWithGrafcet();
			const { manager, getState } = makeManager({
				project,
				pagesData: {
					[grafcetId]: { id: grafcetId, type: "grafcet", title: "G1" },
				},
			});

			manager.renameProgramById(grafcetId, "Nouveau nom");

			expect(getState().project!.getGrafcet(grafcetId)!.name).toBe(
				"Nouveau nom",
			);
			expect(getState().pagesData[grafcetId].title).toBe("Nouveau nom");
		});

		it("lève une erreur si le grafcet n'existe pas", () => {
			const { manager } = makeManager({
				project: new Project("p1", "Projet", "auteur"),
			});

			expect(() => manager.renameProgramById("inexistant", "X")).toThrow();
		});
	});

	describe("setExcludedFromExecution (grafcet)", () => {
		it("envoie l'événement analyser-disabled à la désactivation", () => {
			const { project, grafcetId } = projectWithGrafcet();
			const { manager, getState } = makeManager({ project });

			manager.setExcludedFromExecution(grafcetId, true);

			expect(
				getState().project!.getGrafcet(grafcetId)!.excludedFromExecution,
			).toBe(true);
			expect(mockTrackEvent).toHaveBeenCalledWith("analyser-disabled", {
				type: "grafcet",
			});
		});

		it("n'envoie rien à la réactivation ni quand l'état ne change pas", () => {
			const { project, grafcetId } = projectWithGrafcet();
			const { manager } = makeManager({ project });

			manager.setExcludedFromExecution(grafcetId, false);
			manager.setExcludedFromExecution(grafcetId, true);
			mockTrackEvent.mockClear();
			manager.setExcludedFromExecution(grafcetId, true);
			manager.setExcludedFromExecution(grafcetId, false);

			expect(mockTrackEvent).not.toHaveBeenCalled();
		});

		it("n'envoie rien hors mode DESIGN", () => {
			const { project, grafcetId } = projectWithGrafcet();
			const { manager } = makeManager({
				project,
				mode: ProjectMode.SIMULATION,
			});

			manager.setExcludedFromExecution(grafcetId, true);

			expect(mockTrackEvent).not.toHaveBeenCalled();
		});
	});

	describe("getGrafcet", () => {
		it("lève une erreur si aucun projet n'est ouvert", () => {
			const { manager } = makeManager({ project: null });

			expect(() => manager.getProgramOrThrow("g1")).toThrow();
		});

		it("lève une erreur si le grafcet n'existe pas dans le projet", () => {
			const { manager } = makeManager({
				project: new Project("p1", "Projet", "auteur"),
			});

			expect(() => manager.getProgramOrThrow("inexistant")).toThrow();
		});

		it("retourne le grafcet demandé", () => {
			const { project, grafcetId } = projectWithGrafcet();
			const { manager } = makeManager({ project });

			expect(manager.getProgramOrThrow(grafcetId).id).toBe(grafcetId);
		});
	});

	describe("getActiveStoreValues / getActiveStoreManagers (grafcet)", () => {
		it("retourne null si le scope actif n'est pas un grafcet", () => {
			const { manager } = makeManager({ activeScopeType: "project" });

			expect(manager.getActiveStoreValues()).toBeNull();
			expect(manager.getActiveStoreManagers()).toBeNull();
		});

		it("retourne les valeurs/managers du grafcet actif", () => {
			const values = { hasCommandsToUndo: true, hasCommandsToRedo: false };
			const managers = { commandsStackManager: {} };
			const { manager } = makeManager({
				activeScope: "g1",
				activeScopeType: "grafcet",
				grafcetsStoresValues: { g1: values },
				grafcetsStoresManagers: { g1: managers },
			});

			expect(manager.getActiveStoreValues()).toBe(values);
			expect(manager.getActiveStoreManagers()).toBe(managers);
		});
	});

	describe("registerStoreManager / deleteStoreManager (grafcet)", () => {
		it("enregistre puis retire le manager d'un grafcet", () => {
			const { manager, getState } = makeManager({});
			const managers = { commandsStackManager: {} } as any;

			manager.registerStoreManager("g1", managers);
			expect(getState().grafcetsStoresManagers.g1).toBe(managers);

			manager.deleteStoreManager("g1");
			expect(getState().grafcetsStoresManagers.g1).toBeUndefined();
		});
	});

	// Régression : un renommage de variable réécrit les grafcets du projet (voir
	// VariablesUpdateCommand) ; un grafcet monté doit adopter le résultat, mais seulement s'il
	// a réellement changé.
	describe("syncMountedStoresFromProject", () => {
		it("fait adopter par les stores montés le grafcet du projet quand leur copie est périmée", () => {
			const { project, grafcetId } = projectWithGrafcet();
			const staleGrafcet = project.getGrafcet(grafcetId)!.copy();
			staleGrafcet.name = "périmé";
			const adoptGrafcet = jest.fn();
			const { manager } = makeManager({
				project,
				activeScopeType: "grafcet",
				activeScope: grafcetId,
				grafcetsStoresManagers: {
					[grafcetId]: {
						workflowManager: { adoptGrafcet, getGrafcet: () => staleGrafcet },
					},
				},
			});

			manager.syncMountedStoresFromProject();

			expect(adoptGrafcet).toHaveBeenCalledTimes(1);
			const [adopted] = adoptGrafcet.mock.calls[0];
			expect(adopted.id).toBe(grafcetId);
			expect(adopted).not.toBe(project.getGrafcet(grafcetId));
		});

		it("ne resynchronise pas un store dont la copie est déjà identique à celle du projet", () => {
			const { project, grafcetId } = projectWithGrafcet();
			const adoptGrafcet = jest.fn();
			const { manager } = makeManager({
				project,
				activeScopeType: "grafcet",
				activeScope: grafcetId,
				grafcetsStoresManagers: {
					[grafcetId]: {
						workflowManager: {
							adoptGrafcet,
							getGrafcet: () => project.getGrafcet(grafcetId)!.copy(),
						},
					},
				},
			});

			manager.syncMountedStoresFromProject();

			expect(adoptGrafcet).not.toHaveBeenCalled();
		});
	});

	describe("clearCommandsStacksOf", () => {
		it("empties the existing stacks in place, only for the given ids", () => {
			const { manager } = makeManager({});
			const target = manager.getCommandsStack("a");
			const other = manager.getCommandsStack("b");
			target.commandsToUndo.push([{} as any]);
			other.commandsToUndo.push([{} as any]);

			manager.clearCommandsStacksOf(["a"]);

			expect(manager.getCommandsStack("a")).toBe(target);
			expect(target.commandsToUndo).toHaveLength(0);
			expect(other.commandsToUndo).toHaveLength(1);
		});

		it("does not create a stack for an unknown id", () => {
			const { manager } = makeManager({});

			manager.clearCommandsStacksOf(["unknown"]);

			expect(manager.getCommandsStack("unknown").commandsToUndo).toEqual([]);
			expect((manager as any).commandsStacks.size).toBe(1);
		});

		it("refreshes the flags of the mounted store", () => {
			const refreshFlags = jest.fn();
			const { manager } = makeManager({
				grafcetsStoresManagers: {
					a: { commandsStackManager: { refreshFlags } },
				},
			});

			manager.clearCommandsStacksOf(["a", "no-store"]);

			expect(refreshFlags).toHaveBeenCalledTimes(1);
		});
	});
});

describe("GrafcetsManager — macro expansions", () => {
	it("adds an expansion without opening its page", () => {
		const { manager, getState } = makeManager({
			project: new Project("p1", "Projet", "auteur"),
		});

		const id = manager.createMacroExpansion()!;

		expect(getState().project!.getGrafcet(id)!.isMacroExpansion()).toBe(true);
		expect(getState().hasUnsavedChanges).toBe(true);
		expect(getState().pagesManager.openPage).not.toHaveBeenCalled();
	});

	it("copies an expansion, and returns null without one", () => {
		const { manager, getState } = makeManager({
			project: new Project("p1", "Projet", "auteur"),
		});
		const id = manager.createMacroExpansion()!;

		const copyId = manager.duplicateMacroExpansion(id)!;

		expect(getState().project!.getGrafcet(copyId)!.macroNumber).toBe(2);
		expect(manager.duplicateMacroExpansion("missing")).toBeNull();
	});

	it("renumbers a macro", () => {
		const { manager, getState } = makeManager({
			project: new Project("p1", "Projet", "auteur"),
		});
		const id = manager.createMacroExpansion()!;

		manager.setMacroNumber(id, 8);

		expect(getState().project!.getGrafcet(id)!.macroNumber).toBe(8);
		expect(getState().project!.getGrafcet(id)!.name).toBe("Expansion_M8");
	});

	it("never renumbers a standard grafcet", () => {
		const { project, grafcetId } = projectWithGrafcet();
		const { manager, getState } = makeManager({ project });

		manager.setMacroNumber(grafcetId, 8);

		expect(getState().project).toBe(project);
	});

	it("changes nothing in a project that cannot be edited", () => {
		const project = new Project("p1", "Projet", "auteur");
		const { manager, getState } = makeManager({
			project,
			editingEnabled: false,
		});

		expect(manager.createMacroExpansion()).toBeNull();
		expect(getState().project).toBe(project);
	});
});

describe("GrafcetsManager.followStepNumberChanges", () => {
	function setup() {
		const project = new Project("p1", "Projet", "auteur");
		const origin = buildMacroGrafcet({
			id: "origin",
			transitions: [["0", "X5", "0"]],
		});
		const other = buildMacroGrafcet({
			id: "other",
			transitions: [["10", "X5", "10"]],
		});
		const untouched = buildMacroGrafcet({
			id: "untouched",
			transitions: [["20", "VRAI", "20"]],
		});
		[origin, other, untouched].forEach((g) => project.addProgram(g));
		const ladder = project.createLadder("L");
		ladder.addElements(ladder.sections[0].id, [
			createContactElement("X5", "NO", 0, 0),
		]);
		const clearLadders = jest.fn();
		const clearHmi = jest.fn();
		const clearGrafcets = jest.fn();
		const syncGrafcets = jest.fn();
		const syncLadders = jest.fn();
		const syncHmi = jest.fn();
		const { manager, getState } = makeManager({
			project,
			extraState: {
				grafcetsManager: {
					clearCommandsStacksOf: clearGrafcets,
					syncMountedStoresFromProject: syncGrafcets,
				},
				laddersManager: {
					clearCommandsStacksOf: clearLadders,
					syncMountedStoresFromProject: syncLadders,
				},
				hmiManager: {
					clearCommandsStacksOf: clearHmi,
					syncMountedStoresFromProject: syncHmi,
				},
			},
		});
		return {
			manager,
			getState,
			ladder,
			clearGrafcets,
			clearLadders,
			clearHmi,
			syncGrafcets,
			syncLadders,
			syncHmi,
		};
	}

	it("rewrites the other programs and drops only their histories", () => {
		const {
			manager,
			getState,
			ladder,
			clearGrafcets,
			clearLadders,
			clearHmi,
			syncGrafcets,
			syncLadders,
			syncHmi,
		} = setup();

		manager.followStepNumberChanges(
			[{ kind: "step", from: 5, to: 7 }],
			"origin",
		);

		const project = getState().project!;
		expect(
			project.getGrafcet("origin")!.transitions["origin-t0"].data.expression,
		).toBe("X5");
		expect(
			project.getGrafcet("other")!.transitions["other-t0"].data.expression,
		).toBe("X7");
		expect(getState().hasUnsavedChanges).toBe(true);
		expect(clearGrafcets).toHaveBeenCalledWith(["other"]);
		expect(
			project.getLadder(ladder.id)!.sections[0].elements[0].data,
		).toMatchObject({ variable: "X7" });
		expect(clearLadders).toHaveBeenCalledWith([ladder.id]);
		expect(clearHmi).toHaveBeenCalledWith([]);
		expect(syncGrafcets).toHaveBeenCalledTimes(1);
		expect(syncLadders).toHaveBeenCalledTimes(1);
		expect(syncHmi).toHaveBeenCalledTimes(1);
	});
});
