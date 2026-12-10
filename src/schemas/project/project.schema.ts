import { Dialect } from "@/expression-language/dialect.enum";
import { Keyword } from "@/expression-language/keyword.enum";
import { getKeywordString } from "@/expression-language/keywords";
import { parseConstantLiteral } from "@/schemas/variable/constant-value";
import Grafcet, {
	MACRO_EXPANSION_NAME_PREFIX,
} from "../grafcet/grafcet.schema";
import StepNumberChangeHelper, {
	type StepNumberChange,
} from "../grafcet/helpers/step-number-change.helper";
import buildMacroExpansion from "../grafcet/builders/macro-expansion.builder";
import MacroStepHelper from "../grafcet/helpers/macro-step.helper";
import Ladder, { DEFAULT_MAIN_NAME } from "../ladder/ladder.schema";
import Program, { PROGRAM_TYPES, ProgramType } from "../program/program.schema";
import { createRandomId } from "@/ids";
import { nextAvailableName } from "@/lib/naming";
import { isRecord, getOwnPropertyValue } from "@/lib/object";
import Variable from "../variable/variable.schema";
import HmiPage from "../hmi/hmi-page.schema";
import type { HardwareTarget } from "../hardware/hardware-target.schema";
import type { Scene3d } from "../3d-scene/scene3d.schema";

export const DEFAULT_PROJECT_NAME = "Nouveau projet";

/**
 * Ramène un `dialect` lu vers une valeur de l'enum. Le pipeline de migration convertit déjà
 * l'ancien codage numérique (`0`/`1`), mais les brouillons d'autosave ne passent pas par lui :
 * un brouillon écrit avant le déploiement du dialecte en chaîne peut encore porter un nombre.
 * Toute valeur non reconnue — absente comprise, cas des projets antérieurs au dialecte
 * configurable, tous écrits en français — retombe sur le français. Une valeur *présente* mais
 * non reconnue (dialecte corrompu) est en plus signalée par un `console.warn`.
 */
function normalizeDialect(raw: unknown): Dialect {
	if (raw === Dialect.EN || raw === 1) return Dialect.EN;
	if (raw !== undefined && raw !== null && raw !== Dialect.FR && raw !== 0) {
		console.warn(
			`Dialecte non reconnu (${JSON.stringify(raw)}), français par défaut`,
		);
	}
	return Dialect.FR;
}

/**
 * Énoncé pédagogique d'un projet : le contexte, les consignes et le travail demandé, rédigés
 * par l'enseignant. Optionnel — un projet peut n'être qu'un système à simuler.
 *
 * Objet (et non simple chaîne) pour pouvoir accueillir plus tard d'autres volets (objectifs,
 * indices, critères de validation) sans changer la forme du champ.
 */
export type Exercise = {
	/** Texte de l'énoncé, en Markdown. */
	statement: string;
};

/**
 * Version de la **forme d'un projet**. À incrémenter quand la structure change, en ajoutant
 * la migration correspondante.
 *
 * Déclarée ici, dans le schéma, et non dans la couche persistance : c'est le projet qui
 * définit sa propre forme. La persistance la lit pour savoir quelles migrations appliquer —
 * dépendance dans ce sens, jamais l'inverse.
 *
 * Portée **par chaque projet**, et non par le stockage : deux projets de versions différentes
 * peuvent ainsi cohabiter, et une version ancienne de l'application peut lister tous les
 * projets tout en refusant proprement d'ouvrir ceux qui la dépassent.
 */
export const PROJECT_SCHEMA_VERSION = 7;

export default class Project {
	id: string;
	schemaVersion: number;
	name: string;
	creationDate: Date;
	lastModificationDate: Date;
	author?: string;
	/**
	 * Dialecte dans lequel les expressions du projet sont écrites (`ET` ou `AND`).
	 *
	 * Propriété du **projet**, et non préférence de l'utilisateur : les expressions sont
	 * stockées en texte, donc le dialecte qui les a écrites doit voyager avec elles. Sans
	 * quoi un projet rédigé en anglais deviendrait illisible chez quelqu'un réglé en français.
	 */
	dialect: Dialect;
	variables: Variable[];
	/**
	 * Les programmes du projet, toutes notations confondues. Le niveau projet ne connaît
	 * que `Program` ; chaque notation garde ses spécificités chez elle.
	 */
	programs: Record<string, Program>;
	/** Pages HMI du projet, indexées par id. */
	hmiPages: Record<string, HmiPage>;
	/** Énoncé pédagogique du projet — absent si l'auteur n'en a pas rédigé. */
	exercise?: Exercise;
	/** Hardware target chosen by the user. Absent on projects saved before this field existed: same meaning as `null` (purely virtual project). */
	hardwareTarget?: HardwareTarget | null;
	/** 3D simulation scene of the project. Absent on projects saved before this field existed: same meaning as `null` (no scene). */
	scene3d?: Scene3d | null;

	constructor(id: string, name: string, author: string) {
		this.id = id;
		this.schemaVersion = PROJECT_SCHEMA_VERSION;
		this.name = name;
		this.creationDate = new Date();
		this.lastModificationDate = new Date();
		this.author = author;
		this.dialect = Dialect.FR;
		this.variables = [];
		this.programs = {};
		this.hmiPages = {};
		// Chaque projet porte toujours un Main — voir `createMain`.
		this.createMain();
	}

	//=============== PROGRAMMES, TOUTES NOTATIONS ===============

	getProgram(programId: string): Program | undefined {
		return this.programs[programId];
	}

	/**
	 * Vue calculée : un nouveau `Record` est construit à chaque appel. Le capturer dans une
	 * variable plutôt que relire `project.ladders`/`project.grafcets` en boucle.
	 */
	getProgramsOfType<T extends Program>(type: ProgramType): Record<string, T> {
		const result: Record<string, T> = {};
		for (const id in this.programs) {
			if (this.programs[id].type === type) result[id] = this.programs[id] as T;
		}
		return result;
	}

	/** Programmes pris en compte par l'analyse, la compilation et la simulation : les programmes
	 * exclus de l'exécution (illustratifs) n'en font pas partie. */
	getExecutedPrograms(): Program[] {
		return Object.values(this.programs).filter((program) =>
			program.isExecutedAmong(this.programs),
		);
	}

	/** Executed programs that analysis and compilation take into account: an empty program that is
	 * skipped when empty is left out. */
	getAnalysedPrograms(): Program[] {
		return this.getExecutedPrograms().filter(
			(program) => !(program.isEmpty() && program.isSkippedWhenEmpty()),
		);
	}

	getExecutedLadders(): Ladder[] {
		return Object.values(this.ladders).filter(
			(ladder) => !ladder.excludedFromExecution,
		);
	}

	getExecutedGrafcets(): Grafcet[] {
		return Object.values(this.grafcets).filter((grafcet) =>
			grafcet.isExecutedAmong(this.programs),
		);
	}

	addProgram(program: Program): void {
		if (this.programs[program.id]) {
			throw new Error(
				`Program with id ${program.id} already exists in the project.`,
			);
		}
		this.programs[program.id] = program;
		this.touch();
	}

	updateProgram(program: Program) {
		this.programs[program.id] = program;
		this.touch();
	}

	/** Nom auto-généré au format "Label_N" pour un nouveau programme — unique parmi tous les
	 * programmes du projet, indépendamment de leur type (ladders et grafcets partagent le même
	 * dossier dans l'explorateur, donc le même espace de noms). */
	nextProgramName(label: string): string {
		return nextAvailableName(
			label,
			Object.values(this.programs).map((program) => program.name),
		);
	}

	/** Ne supprime jamais le Main : un projet en porte toujours exactement un. */
	deleteProgram(programId: string) {
		const program = this.programs[programId];
		if (program && this.isMainProgram(program)) return;
		delete this.programs[programId];
		this.touch();
	}

	//=============== GRAFCET ===============
	//Accesseurs typés, pour que le code propre au GRAFCET n'ait pas à transtyper partout

	get grafcets(): Record<string, Grafcet> {
		return this.getProgramsOfType<Grafcet>("grafcet");
	}

	getGrafcet(grafcetId: string): Grafcet | undefined {
		const program = this.programs[grafcetId];
		return program?.type === "grafcet" ? (program as Grafcet) : undefined;
	}

	createGrafcet(name: string): Grafcet {
		const grafcet = new Grafcet(createRandomId(), name);
		this.addProgram(grafcet);
		return grafcet;
	}

	/** Adds the expansion of a new macro, numbered after the highest of the project. */
	createMacroExpansion(): Grafcet {
		const macroNumber = MacroStepHelper.getNextMacroNumber(this.programs);
		const grafcet = buildMacroExpansion(
			this.availableMacroExpansionName(macroNumber),
			macroNumber,
		);
		this.addProgram(grafcet);
		return grafcet;
	}

	/** "Expansion_M5", suffixed when another program already has that name. */
	availableMacroExpansionName(macroNumber: number): string {
		const name = `${MACRO_EXPANSION_NAME_PREFIX}${macroNumber}`;
		return Object.values(this.programs).some((program) => program.name === name)
			? this.nextProgramName(name)
			: name;
	}

	/**
	 * Sets the macro number of an expansion. A generated name ("Expansion_M5", possibly suffixed
	 * by a collision) follows the number; any other name is kept.
	 */
	setMacroExpansionNumber(expansionId: string, macroNumber: number | "") {
		const expansion = this.getGrafcet(expansionId);
		if (!expansion?.isMacroExpansion()) return;
		const previous = expansion.macroNumber;
		const followsNumber =
			typeof previous === "number" &&
			typeof macroNumber === "number" &&
			new RegExp(`^${MACRO_EXPANSION_NAME_PREFIX}${previous}(_\\d+)?$`).test(
				expansion.name,
			);
		expansion.macroNumber = macroNumber;
		if (followsNumber) {
			expansion.name = this.availableMacroExpansionName(macroNumber);
		}
		this.touch();
	}

	//=============== LADDER ===============
	//Accesseurs typés, pour que le code propre au Ladder n'ait pas à transtyper partout

	get ladders(): Record<string, Ladder> {
		return this.getProgramsOfType<Ladder>("ladder");
	}

	getLadder(ladderId: string): Ladder | undefined {
		const program = this.programs[ladderId];
		return program?.type === "ladder" ? (program as Ladder) : undefined;
	}

	createLadder(name: string): Ladder {
		const ladder = new Ladder(createRandomId(), name);
		this.addProgram(ladder);
		return ladder;
	}

	//=============== HMI ===============

	getHmiPage(hmiPageId: string): HmiPage | undefined {
		return this.hmiPages[hmiPageId];
	}

	/** Même principe que `nextProgramName`, pour une nouvelle page HMI. */
	nextHmiPageName(label: string): string {
		return nextAvailableName(
			label,
			Object.values(this.hmiPages).map((page) => page.name),
		);
	}

	createHmiPage(name: string): HmiPage {
		// La toute première page HMI du projet devient automatiquement la page principale (voir
		// `HmiPage.isMain`) — sans ça, aucune page n'en porterait tant que l'utilisateur n'ouvre pas
		// le panel de propriétés pour en désigner une.
		const isMain = Object.keys(this.hmiPages).length === 0;
		const page = HmiPage.create(name, isMain);
		this.hmiPages[page.id] = page;
		this.touch();
		return page;
	}

	updateHmiPage(page: HmiPage): void {
		this.hmiPages[page.id] = page;
		this.touch();
	}

	deleteHmiPage(hmiPageId: string): void {
		delete this.hmiPages[hmiPageId];
		this.touch();
	}

	/** Page affichée par défaut par la vue simulation HMI (voir `HmiSimulationPageView`) — celle
	 * marquée `isMain`, ou la première du projet si aucune ne l'est encore (ex. projet migré avant
	 * l'introduction de ce champ, voir `v0-to-v1`). */
	getMainHmiPage(): HmiPage | undefined {
		return (
			Object.values(this.hmiPages).find((page) => page.isMain) ??
			Object.values(this.hmiPages)[0]
		);
	}

	/** Même règle que `getMainHmiPage` (repli sur la première page incluse). */
	isMainHmiPage(hmiPageId: string): boolean {
		return this.getMainHmiPage()?.id === hmiPageId;
	}

	/** Une seule page principale à la fois : les autres perdent le statut. */
	setMainHmiPage(hmiPageId: string): void {
		for (const id in this.hmiPages) {
			this.hmiPages[id].isMain = id === hmiPageId;
		}
		this.touch();
	}

	//=============== MAIN ===============

	private isMainProgram(program: Program): program is Ladder {
		return program instanceof Ladder && program.isMain();
	}

	/** Le programme Main du projet — invariant garanti par le constructeur/`deleteProgram`. */
	get main(): Ladder {
		const found = Object.values(this.programs).find(
			(program): program is Ladder => this.isMainProgram(program),
		);
		if (!found)
			throw new Error("Project has no Main program — invariant violated.");
		return found;
	}

	createMain(name: string = DEFAULT_MAIN_NAME): Ladder {
		const existing = Object.values(this.programs).some((program) =>
			this.isMainProgram(program),
		);
		if (existing) throw new Error("A project can only have one Main program.");
		const main = new Ladder(createRandomId(), name, undefined, "main");
		this.addProgram(main);
		return main;
	}

	//=============== NOMS ===============

	/** Variable déclarée dans le projet portant ce mnémonique (comparaison exacte). Les variables
	 * système `_SYS_*` n'ont pas d'instance dans le projet et ne sont donc jamais trouvées. */
	findVariableByMnemonic(mnemonic: string): Variable | undefined {
		return this.variables.find((variable) => variable.mnemonic === mnemonic);
	}

	/** A constant is never bound to an HMI widget: a binding persisted on one is ignored, for
	 * reading and for writing. An unknown mnemonic counts as bindable. */
	isMnemonicBindable(mnemonic: string): boolean {
		return !this.findVariableByMnemonic(mnemonic)?.isReadOnly();
	}

	/** Taken by a variable or claimed by a program (a timer block's name, for example). */
	isMnemonicTaken(mnemonic: string): boolean {
		return (
			this.findVariableByMnemonic(mnemonic) !== undefined ||
			this.isMnemonicClaimedByAnyProgram(mnemonic)
		);
	}

	/** Every program counts, those excluded from execution included. */
	isMnemonicClaimedByAnyProgram(mnemonic: string): boolean {
		return Object.values(this.programs).some((program) =>
			program.claimsMnemonic(mnemonic),
		);
	}

	/**
	 * Change le dialecte du projet en traduisant les mots-clés de toutes les expressions.
	 *
	 * Sans cette traduction, passer de FR à EN rendrait chaque `ET` méconnaissable : l'analyse
	 * le prendrait pour un identifiant inconnu.
	 *
	 * Le Ladder n'est pas concerné : ses contacts/bobines référencent une variable par simple
	 * mnémonique, sans expression textuelle à traduire.
	 */
	setDialect(dialect: Dialect): void {
		if (dialect === this.dialect) return;
		const from = this.dialect;
		Object.values(this.programs).forEach((program) => {
			program.translateExpressionsKeywords(from, dialect);
		});
		this.variables = this.variables.map((variable) => {
			if (variable.zone !== "constant" || variable.type !== "BOOL")
				return variable;
			const isTrue = parseConstantLiteral(variable.value ?? "", "BOOL", from);
			if (isTrue === null) return variable;
			const translated = variable.copy();
			translated.value = getKeywordString(
				isTrue ? Keyword.TRUE : Keyword.FALSE,
				dialect,
			);
			return translated;
		});
		this.dialect = dialect;
		this.touch();
	}

	/**
	 * Rewrites every reference to the renamed mnemonics (`{ from: to }`) in all the grafcets,
	 * ladders and HMI pages. The renames apply simultaneously: swapping two names is safe.
	 * `exceptProgramId` leaves one program untouched.
	 */
	renameMnemonicReferences(
		renames: Record<string, string>,
		exceptProgramId?: string,
	): void {
		if (Object.keys(renames).length === 0) return;
		Object.values(this.programs).forEach((program) => {
			if (program.id === exceptProgramId) return;
			program.renameVariableReferences(renames, this.dialect);
		});
		Object.values(this.hmiPages).forEach((page) => {
			page.renameVariableReferences(renames);
		});
	}

	/**
	 * Makes every expression and referral of the project follow renumbered steps or macros, in
	 * the grafcets, ladders and HMI pages. `exceptProgramId` leaves one program untouched, for the
	 * one whose own edit already carries the change.
	 */
	followStepNumberChanges(
		changes: StepNumberChange[],
		exceptProgramId?: string,
	): void {
		if (changes.length === 0) return;
		this.renameMnemonicReferences(
			StepNumberChangeHelper.toMnemonicRenames(changes),
			exceptProgramId,
		);
		Object.values(this.grafcets).forEach((grafcet) => {
			if (grafcet.id !== exceptProgramId)
				StepNumberChangeHelper.renumberReferrals(grafcet, changes);
		});
	}

	/**
	 * Renames the variables whose mnemonic is a key of `renames` and every reference to them.
	 * Mnemonics absent from the project are ignored. Throws, leaving the project untouched,
	 * if the renames would give two variables the same mnemonic.
	 */
	renameMnemonics(renames: Record<string, string>): void {
		const applicable: Record<string, string> = {};
		for (const variable of this.variables) {
			const to = getOwnPropertyValue(renames, variable.mnemonic);
			if (to !== undefined && to !== variable.mnemonic) {
				applicable[variable.mnemonic] = to;
			}
		}
		if (Object.keys(applicable).length === 0) return;

		const finalMnemonics = this.variables.map(
			(variable) =>
				getOwnPropertyValue(applicable, variable.mnemonic) ?? variable.mnemonic,
		);
		const duplicate = finalMnemonics.find(
			(mnemonic, i) => finalMnemonics.indexOf(mnemonic) !== i,
		);
		if (duplicate !== undefined) {
			throw new Error(`Renaming would duplicate the mnemonic "${duplicate}"`);
		}

		this.variables = this.variables.map((variable) => {
			const to = getOwnPropertyValue(applicable, variable.mnemonic);
			return to === undefined
				? variable
				: variable.update({ mnemonic: to }, this.dialect);
		});
		this.renameMnemonicReferences(applicable);
		this.touch();
	}

	touch() {
		this.lastModificationDate = new Date();
	}

	/**
	 * Reconstruit une instance sans repasser par le constructeur — donc sans fabriquer de Main :
	 * le Main fait partie des données réhydratées (`copy`/`createFromJSON` réassignent `programs`
	 * juste après), ce n'est pas au moteur de reconstruction de le créer.
	 */
	private static rehydrate(source: object): Project {
		const project = Object.assign(
			Object.create(Project.prototype) as Project,
			source,
		);
		// Détache les instances Date : une copie ne doit jamais partager les dates de l'original.
		// `new Date` accepte aussi bien une Date (copie mémoire) qu'une chaîne ISO (`createFromJSON`).
		project.creationDate = new Date(project.creationDate);
		project.lastModificationDate = new Date(project.lastModificationDate);
		return project;
	}

	copy(): Project {
		const newProject = Project.rehydrate(this);
		// Copie superficielle : les `Variable` sont immuables (voir `Variable.update`), donc les
		// instances inchangées sont réutilisées par référence — seul le tableau doit être distinct
		// (les commandes add/remove le mutent en place).
		newProject.variables = this.variables.slice();
		newProject.programs = {};
		for (const programId in this.programs) {
			newProject.programs[programId] = this.programs[programId].copy();
		}
		newProject.hmiPages = {};
		for (const hmiPageId in this.hmiPages) {
			newProject.hmiPages[hmiPageId] = this.hmiPages[hmiPageId].copy();
		}
		return newProject;
	}

	/**
	 * Copie du projet où seul `program` est remplacé — les autres programmes, les pages HMI et
	 * les variables sont réutilisés par référence. Pour le flux d'édition d'un programme, qui ne
	 * touche à rien d'autre : évite de cloner en profondeur tout le reste du projet à chaque
	 * commande. `copy()` reste requis pour les mutations qui touchent au projet lui-même.
	 */
	copyWithProgram(program: Program): Project {
		const newProject = Project.rehydrate(this);
		newProject.programs = { ...this.programs, [program.id]: program };
		return newProject;
	}

	/**
	 * Copy of the project where only `page` (same id as an existing page) is replaced: the
	 * programs, the variables and the other HMI pages are reused by reference, and `page` is
	 * adopted as is, without a copy. The `programs` and `hmiPages` records are distinct from
	 * the original's.
	 */
	copyWithHmiPage(page: HmiPage): Project {
		const newProject = Project.rehydrate(this);
		newProject.programs = { ...this.programs };
		newProject.hmiPages = { ...this.hmiPages, [page.id]: page };
		return newProject;
	}

	/**
	 * Whether raw data, already migrated to the current schema version, has the minimal shape
	 * `createFromJSON` needs to rebuild a coherent project.
	 */
	static hasValidShape(raw: unknown): boolean {
		if (!isRecord(raw)) return false;
		if (typeof raw.name !== "string") return false;
		if (!Array.isArray(raw.variables)) return false;
		if (raw.hmiPages !== undefined && !isRecord(raw.hmiPages)) return false;
		if (!isRecord(raw.programs)) return false;
		return Object.entries(raw.programs).every(
			([key, program]) =>
				isRecord(program) &&
				program.id === key &&
				typeof program.name === "string" &&
				PROGRAM_TYPES.includes(program.type as ProgramType),
		);
	}

	static createFromJSON(json: string): Project {
		const jsonParsed = JSON.parse(json);
		const project = Project.rehydrate(jsonParsed);
		project.schemaVersion = jsonParsed.schemaVersion ?? PROJECT_SCHEMA_VERSION;
		project.dialect = normalizeDialect(jsonParsed.dialect);
		project.variables = (jsonParsed.variables || []).map((v: any) =>
			Variable.createFromJSON(JSON.stringify(v)),
		);
		const programs: Record<string, Program> = {};
		for (const programId in jsonParsed.programs) {
			const raw = jsonParsed.programs[programId];
			if (raw?.type === "grafcet") {
				programs[programId] = Grafcet.createFromJSON(JSON.stringify(raw));
			} else if (raw?.type === "ladder") {
				programs[programId] = Ladder.createFromJSON(JSON.stringify(raw));
			} else {
				console.error(`Programme de type inconnu ignoré : ${raw?.type}`);
			}
		}
		project.programs = programs;
		const hmiPages: Record<string, HmiPage> = {};
		for (const hmiPageId in jsonParsed.hmiPages ?? {}) {
			hmiPages[hmiPageId] = HmiPage.createFromJSON(
				JSON.stringify(jsonParsed.hmiPages[hmiPageId]),
			);
		}
		project.hmiPages = hmiPages;
		return project;
	}
}
