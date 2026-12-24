import type HmiSimulationLinkManager from "./managers/hmi-simulation-link.manager";
import type HmiSimulationDisplayManager from "./managers/hmi-simulation-display.manager";
import type { ProjectCapabilities } from "./environment/project-store-environment";
import type { ClipboardStore } from "@/ui/stores/shared/clipboard.store";
import type { ViewDisplayMode } from "./view-display-mode.enum";
import type Scene3dDisplayManager from "./managers/3d-scene/scene3d-display.manager";
import type Scene3dLinkManager from "./managers/3d-scene/scene3d-link.manager";
import type { Scene3d } from "@/schemas/3d-scene/scene3d.schema";
import type HmiPage from "@/schemas/hmi/hmi-page.schema";
import Project from "@/schemas/project/project.schema";
import { Dialect } from "@/expression-language/dialect.enum";
import type {
	HardwareTarget,
	HardwareModelId,
} from "@/schemas/hardware/hardware-target.schema";
import ProjectRepository, {
	StorageLocation,
} from "@/persistence/repositories/project.repository";
import { AnalysisIssues } from "@/bridge/analysis-issues.mapper";
import { GrafcetStoreState } from "../grafcet/grafcet.store";
import { HmiStoreState } from "../hmi/hmi.store";
import { LadderStoreState } from "../ladder/ladder.store";
import ProjectCommandsStackManager from "./managers/commands-stack.manager";
import GrafcetsManager from "./managers/grafcets.manager";
import LaddersManager from "./managers/ladders.manager";
import PagesManager from "./managers/pages.manager";
import HmiManager from "./managers/hmi.manager";
import type { SimulationKind } from "./simulation-kind";
import type ModeManager from "./managers/mode.manager";
import HardwareLinkManager from "./managers/hardware-link/hardware-link.manager";
import type {
	HardwareFirmwareState,
	HardwareObservationState,
	HardwareUploadState,
	HardwareLinkState,
} from "./managers/hardware-link/hardware-link.state";
import SimulationManager from "./managers/simulation/simulation.manager";
import VariablesManager from "./managers/variables.manager";
import ProjectLifecycleManager from "./managers/lifecycle.manager";
import ProjectSharingManager from "./managers/sharing.manager";
import { ProjectMode } from "./project-mode.enum";
import { SimulationMode } from "./simulation-mode.enum";

type SimpleCallback = () => void;

export type PageType =
	| "project-startup"
	| "project-properties"
	| "preferences"
	| "exercise"
	| "hardware-configuration"
	| "scene3d-configuration"
	| "grafcet"
	| "ladder"
	| "variables"
	| "system-variables"
	| "hmi"
	| "hmi-simulation"
	| "embedded-unavailable"
	| "scene3d-view";

/**
 * The variables are managed in the project scope
 */
export type ScopeType = "project" | "grafcet" | "ladder" | "hmi";

/** The kinds of document (grafcet, ladder, HMI page) a tab can open, unlike `ScopeType` which
 * also has the project level. */
export type ProjectDocumentType = Exclude<ScopeType, "project">;

export type PageData = {
	id: string;
	type: PageType;
	title: string;
	/** The page cannot be modified, whatever the mode. */
	locked?: boolean;
};

export type GrafcetStoreValues = Pick<
	GrafcetStoreState,
	"hasCommandsToUndo" | "hasCommandsToRedo"
>;

export type GrafcetStoreManagers = Pick<
	GrafcetStoreState,
	| "viewManager"
	| "copyCutPasteManager"
	| "commandsStackManager"
	| "workflowManager"
>;

export type LadderStoreValues = Pick<
	LadderStoreState,
	"hasCommandsToUndo" | "hasCommandsToRedo"
>;

export type LadderStoreManagers = Pick<
	LadderStoreState,
	| "commandsStackManager"
	| "viewManager"
	| "copyCutPasteManager"
	| "workflowManager"
>;

export type HmiStoreValues = Pick<
	HmiStoreState,
	"hasCommandsToUndo" | "hasCommandsToRedo"
>;

export type HmiStoreManagers = Pick<
	HmiStoreState,
	| "commandsStackManager"
	| "copyCutPasteManager"
	| "selectAllWidgets"
	| "removeSelectedWidgets"
	| "moveSelectedWidgets"
	| "adoptHmiPage"
> & {
	getHmiPage: () => HmiPage;
};

export type PLCConfig = {
	scanTimeMs: number;
};

export type SimulationVariableState = {
	id: string;
	mnemonic: string;
	value: any;
};

/**
 * A single observed value published for an element (e.g. a GRAFCET transition): `label: null`
 * for its evaluated boolean state (receptivity), `label` set to a name (e.g. a timer name `t1`)
 * for a named value among several observables of the same owner.
 */
export type ObservableValueState = {
	label: string | null;
	value: unknown;
};

/**
 * Pure UI state: nothing here has business meaning on its own, it only reflects what's
 * currently shown on screen (dialogs, panels). Kept as one nested object rather than split
 * into its own store: the managers below already read/write it in the same `set()` calls as
 * business fields (e.g. `SimulationManager` opens the watch tables and switches to simulation
 * mode together), so a separate store would just move the mixing elsewhere.
 */
export interface ProjectUiState {
	unsavedChangesDialogVisible: boolean;
	unsavedChangesDialogMessage: string | null;
	onUnsavedChangesDialogCancel: SimpleCallback | null;
	onUnsavedChangesDialogContinue: SimpleCallback | null;
	openModalVisible: boolean;
	newProjectModalVisible: boolean;
	exportModalVisible: boolean;
	saveAsModalVisible: boolean;
	shareModalVisible: boolean;
	shareRequiresCloudModalVisible: boolean;
	analysisResultVisible: boolean;
	crossReferenceResultVisible: boolean;
	scene3dSidePanelVisible: boolean;
	scene3dFloatingVisible: boolean;
	scene3dBrowserTabOpen: boolean;
	scene3dDisplayMode: ViewDisplayMode;
	hmiSimulationFloatingVisible: boolean;
	hmiSimulationDisplayMode: ViewDisplayMode;
	watchTablesVisible: boolean;
	draftConflictModal: {
		visible: boolean;
		projectId: string | null;
		draftData: string | null;
	};
	/**
	 * Affichée quand `saveProject` échoue avec `reason: "conflict"` : un autre appareil a
	 * enregistré ce même projet cloud entre son chargement ici et cette tentative d'écriture.
	 */
	cloudConflictModalVisible: boolean;
	/**
	 * Affichée au premier enregistrement d'un projet neuf tant qu'aucune préférence de lieu de
	 * stockage n'existe (voir `preferences.storage.ts`), ou en repli quand la préférence est
	 * "cloud" mais qu'aucune session n'est active. `onSaveLocationChosen` porte le choix retenu
	 * (`null` si l'utilisateur annule) — appelé par la modale, jamais lu ailleurs.
	 */
	saveLocationModalVisible: boolean;
	onSaveLocationChosen: ((location: StorageLocation | null) => void) | null;
	/**
	 * Affichée à la création du premier projet vierge, tant qu'aucun dialecte par défaut n'est
	 * enregistré. `onDefaultDialectChosen` reçoit le dialecte validé (`null` si la popup est
	 * fermée sans valider) : appelé par la popup, jamais lu ailleurs.
	 */
	defaultDialectModalVisible: boolean;
	onDefaultDialectChosen: ((dialect: Dialect | null) => void) | null;
	/** Shown after the analyser of a program has been disabled. */
	analyserDisabledNoticeVisible: boolean;
}

/**
 * `restoring` tant qu'un projet dont l'id (ou le token de partage) voyage dans l'URL est en
 * cours de réouverture au démarrage : l'écran affiche alors directement le loader, pas la page
 * de démarrage. Repasse à `idle` dès que le projet est ouvert ou que la réouverture échoue.
 */
export type ProjectBootStatus = "restoring" | "idle";

export interface ProjectStoreState {
	//Project
	project: Project | null; //null when no project is opened
	bootStatus: ProjectBootStatus;
	/** Presse-papiers propre à ce projet ouvert (voir `clipboard.store.ts`). */
	clipboard: ClipboardStore;
	/** False: the project is shown but cannot be modified, whatever the mode (see `canEditActivePage`). */
	/** What this project store can do beyond editing and simulating. */
	capabilities: ProjectCapabilities;
	editingEnabled: boolean;
	setEditingEnabled: (enabled: boolean) => void;
	hasUnsavedChanges: boolean;
	/**
	 * Vrai quand la dernière auto-sauvegarde du brouillon a échoué (quota `localStorage` dépassé
	 * le plus souvent). Bascule à chaque tick de `startAutoSave` et sert à afficher un
	 * avertissement persistant invitant à enregistrer manuellement.
	 */
	autoSaveUnavailable: boolean;
	ui: ProjectUiState;
	savingProject: boolean;
	/**
	 * Accès au stockage. Dans le store pour rester substituable : la sauvegarde cloud de la
	 * feuille de route viendra remplacer l'implémentation sans toucher au reste.
	 */
	projectRepository: ProjectRepository;
	activeScope: string; //The currently active scope (used for keyboard shortcuts). The scope can be defined by an objectId (for example, the grafcetId of the currently active grafcet)
	activeScopeType: ScopeType;
	variablesManager: VariablesManager;
	lifecycleManager: ProjectLifecycleManager;

	getProject: () => Project | null;
	finishBoot: () => void; // Sort de l'état `restoring` quand la réouverture au démarrage a échoué

	setProjectName: (newName: string) => void;
	setProjectAuthor: (newAuthor: string) => void;
	setProjectDialect: (dialect: Dialect) => void;
	/** Met à jour l'énoncé du projet. Une valeur vide (après trim) retire l'énoncé. */
	setExerciseStatement: (statement: string) => void;
	/** Chooses the hardware target of the project; `null` removes it (purely virtual project). */
	setHardwareModel: (modelId: HardwareModelId | null) => void;
	/** Replaces the configuration of the current target (same model). No-op without a target. */
	setHardwareTarget: (target: HardwareTarget) => void;
	/** Sets the 3D scene of the project; `null` removes it. */
	setScene3d: (scene: Scene3d | null) => void;
	/**
	 * Wires every unbound point of the current scene: reuses the compatible variable already
	 * carrying the suggested mnemonic, creates the others (one undoable operation for the variables).
	 * Design mode only.
	 */
	createMissingScene3dVariables: () => void;

	setUnsavedChangesDialogVisible: (visible: boolean) => void;
	setNewProjectModalVisible: (visible: boolean) => void;
	setOpenModalVisible: (visible: boolean) => void;
	setExportModalVisible: (visible: boolean) => void;
	setSaveAsModalVisible: (visible: boolean) => void;
	setShareModalVisible: (visible: boolean) => void;
	setShareRequiresCloudModalVisible: (visible: boolean) => void;
	setActiveScope: (scope: string) => void;

	/** True si le projet courant a été ouvert via un token de partage (lecture seule). */
	isSharedProject: boolean;
	/** Token de partage du projet courant (si le propriétaire l'a partagé), null sinon. */
	shareToken: string | null;
	/**
	 * True entre le clic sur « Partager » d'un utilisateur non connecté et l'issue de la modale
	 * de connexion : si la connexion réussit, le partage reprend automatiquement.
	 */
	pendingShareAfterAuth: boolean;
	sharingManager: ProjectSharingManager;

	//=============== SIMULATION ===============
	mode: ProjectMode;
	simulationPaused: boolean;
	simulationMode: SimulationMode;
	/** What the simulation in progress is made of (meaningful in Simulation mode). */
	simulationKind: SimulationKind;
	/** Input variables written by a sensor of the running 3D scene (empty outside a simulation). */
	scene3dDrivenInputIds: string[];
	analysisHasErrors: boolean;
	analysisHasWarnings: boolean;
	analysisErrors: AnalysisIssues;
	analysisWarnings: AnalysisIssues;
	setAnalysisResultVisible: (visible: boolean) => void;
	setCrossReferenceResultVisible: (visible: boolean) => void;
	/**
	 * Texte du champ de filtre du panneau des références croisées. Vit dans le store pour
	 * persister quand le panneau est fermé puis rouvert, et pour qu'un clic droit sur une ligne
	 * de la table des variables puisse le pré-remplir avec un mnémonique.
	 */
	crossReferenceFilter: string;
	/** `true` when the filter must equal a variable name instead of being found inside it. */
	crossReferenceFilterExact: boolean;
	/** Typing in the filter field goes through here with `exact` left false. */
	setCrossReferenceFilter: (filter: string, exact?: boolean) => void;
	/**
	 * Id de la variable de projet à révéler dans sa table de déclaration (défilement + surbrillance
	 * temporaire) au prochain rendu de `VariablesTable`. Remis à `null` par la table une fois la
	 * ligne atteinte. Alimenté par `useGotoVariableDeclaration`.
	 */
	variableToReveal: string | null;
	setVariableToReveal: (variableId: string | null) => void;
	setWatchTablesVisible: (visible: boolean) => void;
	setAnalyserDisabledNoticeVisible: (visible: boolean) => void;
	plcConfig: PLCConfig;
	/**
	 * The current values of the variables during simulation, used to display them in the UI
	 */
	simulationVariablesStates: Record<string, SimulationVariableState>;
	/**
	 * Même donnée que `simulationVariablesStates`, mais indexée par mnémonique plutôt que par id.
	 * Écrite au même instant, au même unique point d'écriture (`publishCycleState`) — ce n'est pas
	 * un cache invalidé, c'est une seconde vue. Permet aux abonnés qui résolvent une variable par
	 * mnémonique (nœuds Ladder, widgets HMI) un accès indexé plutôt qu'un parcours linéaire par cycle.
	 */
	simulationVariablesStatesByMnemonic: Record<string, SimulationVariableState>;
	/**
	 * Current values of the variables observed during simulation (e.g. a transition's
	 * receptivity, or a named timer's elapsed time), indexed by the id of their owner element.
	 *
	 * Held here, in the reactive state, rather than in a private field mutated by the manager:
	 * a Zustand selector only re-runs when the piece of state it reads actually changes.
	 */
	observableExpressionsValues: Record<string, ObservableValueState[]>;
	/**
	 * Variables actuellement forcées pendant la simulation : id de variable → valeur imposée.
	 * Miroir réactif de la table de forçage du PLC, pour permettre à l'UI de savoir quelles
	 * variables sont forcées sans interroger le PLC directement.
	 */
	forcedVariables: Record<string, unknown>;
	simulationManager: SimulationManager;

	//=============== HARDWARE LINK ===============
	hardwareLink: HardwareLinkState;
	hardwareFirmware: HardwareFirmwareState;
	hardwareUpload: HardwareUploadState;
	hardwareObservation: HardwareObservationState;
	hardwareLinkManager: HardwareLinkManager;
	scene3dLinkManager: Scene3dLinkManager;
	scene3dDisplayManager: Scene3dDisplayManager;
	modeManager: ModeManager;

	//=============== COMMANDS ===============
	hasCommandsToUndo: boolean;
	hasCommandsToRedo: boolean;
	commandsStackManager: ProjectCommandsStackManager;
	/**
	 * Undo/redo on the active document. See `undo-redo.ts` for the scoping rule.
	 */
	undoActiveScope: () => void;
	redoActiveScope: () => void;

	//=============== GRAFCETS ===============
	/**
	 * The grafcet stores values, indexed by grafcetId, to be able to update some components that are out of the grafcet context
	 */
	grafcetsStoresValues: Record<string, GrafcetStoreValues>;
	grafcetsStoresManagers: Record<string, GrafcetStoreManagers>; //The managers are used to call functions that are not pure actions, for example the copyCutPasteManager to copy and paste elements
	grafcetsManager: GrafcetsManager;

	//=============== LADDERS ===============
	laddersStoresValues: Record<string, LadderStoreValues>;
	laddersStoresManagers: Record<string, LadderStoreManagers>;
	laddersManager: LaddersManager;

	//=============== HMI ===============
	hmiStoresValues: Record<string, HmiStoreValues>;
	hmiStoresManagers: Record<string, HmiStoreManagers>;
	hmiManager: HmiManager;
	/** Page HMI actuellement affichée par l'onglet "Simulation HMI" (voir
	 * `HmiSimulationPageView`), `null` si cet onglet n'est pas ouvert. Distinct de `activePageId` :
	 * la navigation entre pages HMI en simulation (voir `HmiManager.navigateHmiSimulation`) ne
	 * touche pas au système d'onglets de conception. */
	hmiSimulationActivePageId: string | null;
	hmiSimulationDisplayManager: HmiSimulationDisplayManager;
	hmiSimulationLinkManager: HmiSimulationLinkManager | null;

	//=============== PAGES ===============
	pagesData: Record<string, PageData>;
	pagesOrder: string[]; //The ids of the pages in the order they are displayed
	activePageId: string | null; //The id of the currently active page, or null if no page is active
	pagesManager: PagesManager;
}

export type ProjectStoreSetFunction = (
	partial:
		| ProjectStoreState
		| Partial<ProjectStoreState>
		| ((
				state: ProjectStoreState,
		  ) => ProjectStoreState | Partial<ProjectStoreState>),
) => void;

export type ProjectStoreGetFunction = () => ProjectStoreState;
