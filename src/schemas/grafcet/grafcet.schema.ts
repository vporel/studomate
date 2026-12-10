import { Dialect } from "@/expression-language/dialect.enum";
import IdentifierRenamer from "@/expression-language/identifier-renamer";
import KeywordTranslator from "@/expression-language/keyword-translator";
import Program, { ProgramType } from "@/schemas/program/program.schema";
import Action, { ActionType } from "./action.schema";
import Comment from "./comment.schema";
import Connection, { HandleType } from "./connection.schema";
import Element, { ElementConstructor, ElementType } from "./element.schema";
import MacroStepHelper from "./helpers/macro-step.helper";
import StepNumberChangeHelper, {
	type StepNumberChange,
} from "./helpers/step-number-change.helper";
import StepReferralSourceHelper from "./helpers/step-referral-source.helper";
import StepHelper from "./helpers/step.helper";
import JunctionAndEnd from "./junction-and-end.schema";
import JunctionAndStart from "./junction-and-start.schema";
import JunctionOrEnd from "./junction-or-end.schema";
import JunctionOrStart from "./junction-or-start.schema";
import MacroStep from "./macro-step.schema";
import { Dimensions, XYPosition } from "./shared-types";
import StepReferralSource from "./step-referral-source.schema";
import StepReferralTarget from "./step-referral-target.schema";
import Step, { StepMacroRole } from "./step.schema";
import Transition from "./transition.schema";

/** Nom par défaut d'un GRAFCET construit sans nom explicite (voir `GrafcetBuilder`) — distinct de
 * `GRAFCET_NAME_LABEL`, propre à la création d'un nouveau GRAFCET depuis l'UI. */
export const DEFAULT_GRAFCET_NAME = "Sans titre";

/** Base du nom auto-généré ("Grafcet_1", "Grafcet_2"...) à la création — voir
 * `Project.nextProgramName`. */
export const GRAFCET_NAME_LABEL = "Grafcet";

/** Start of the name of a macro expansion, followed by its macro number ("Expansion_M5"). */
export const MACRO_EXPANSION_NAME_PREFIX = "Expansion_M";

export type GrafcetRole = "standard" | "macro-expansion";

/** A4 portrait at 96 dpi: the smallest page of a grafcet, and the one of a grafcet without `pageSize`. */
export const GRAFCET_DEFAULT_PAGE_SIZE: Readonly<Dimensions> = {
	width: 794,
	height: 1123,
};

/** Twice A4 on each axis: the largest page of a grafcet. */
export const GRAFCET_MAX_PAGE_SIZE: Readonly<Dimensions> = {
	width: GRAFCET_DEFAULT_PAGE_SIZE.width * 2,
	height: GRAFCET_DEFAULT_PAGE_SIZE.height * 2,
};

/**
 * Classe de schéma et collection portant chaque type d'élément.
 *
 * **Source unique de vérité.** Le `satisfies Record<ElementType, …>` la rend **exhaustive à
 * la compilation** : ajouter un type d'élément sans l'inscrire ici ne compile plus.
 */
const ELEMENT_COLLECTIONS = {
	step: { collection: "steps", schema: Step },
	action: { collection: "actions", schema: Action },
	transition: { collection: "transitions", schema: Transition },
	"step-referral-source": {
		collection: "stepsReferralsSources",
		schema: StepReferralSource,
	},
	"step-referral-target": {
		collection: "stepsReferralsTargets",
		schema: StepReferralTarget,
	},
	"junction-and-start": {
		collection: "junctionsAndStarts",
		schema: JunctionAndStart,
	},
	"junction-and-end": {
		collection: "junctionsAndEnds",
		schema: JunctionAndEnd,
	},
	"junction-or-start": {
		collection: "junctionsOrStarts",
		schema: JunctionOrStart,
	},
	"junction-or-end": { collection: "junctionsOrEnds", schema: JunctionOrEnd },
	comment: { collection: "comments", schema: Comment },
	"macro-step": { collection: "macroSteps", schema: MacroStep },
} as const satisfies Record<ElementType, { collection: string; schema: any }>;

const ELEMENT_TYPES_ENTRIES = Object.entries(ELEMENT_COLLECTIONS) as [
	ElementType,
	(typeof ELEMENT_COLLECTIONS)[ElementType],
][];

export const GRAFCET_ELEMENT_CLASSES = Object.fromEntries(
	ELEMENT_TYPES_ENTRIES.map(([type, { schema }]) => [type, schema]),
) as unknown as Record<ElementType, ElementConstructor<any>>;

/**
 * Les collections d'éléments sont indexées par id (`Record<string, T>`), pas des tableaux :
 * on cherche un élément par son id (analyseurs, helpers, compilateur), jamais par position, et
 * l'ordre n'a aucun sens — chaque élément porte sa position `x/y`, qui suffit à le placer.
 * Même forme que `Project.programs` / `Project.hmiPages`.
 *
 * `connections` reste un tableau : une connexion se cherche par extrémité (`source.id` /
 * `target.id`), jamais par une clé propre, donc un `Record` n'accélérerait rien — et le tableau
 * est plus compact en JSON.
 */
export default class Grafcet extends Program {
	readonly type: ProgramType = "grafcet";

	role: GrafcetRole = "standard";
	/** Size of the drawing area, absent for the default one. */
	pageSize?: Dimensions;

	/** Number of the macro-step a macro expansion details, empty for a standard grafcet. */
	macroNumber: number | "" = "";

	steps: Record<string, Step> = {};
	macroSteps: Record<string, MacroStep> = {};
	actions: Record<string, Action> = {};
	transitions: Record<string, Transition> = {};
	stepsReferralsSources: Record<string, StepReferralSource> = {};
	stepsReferralsTargets: Record<string, StepReferralTarget> = {};
	junctionsAndStarts: Record<string, JunctionAndStart> = {};
	junctionsAndEnds: Record<string, JunctionAndEnd> = {};
	junctionsOrStarts: Record<string, JunctionOrStart> = {};
	junctionsOrEnds: Record<string, JunctionOrEnd> = {};
	comments: Record<string, Comment> = {};
	connections: Connection[] = [];

	constructor(id: string, name: string) {
		super(id, name);
	}

	getPageSize(): Readonly<Dimensions> {
		return this.pageSize ?? GRAFCET_DEFAULT_PAGE_SIZE;
	}

	setPageSize({ width, height }: Dimensions): void {
		this.pageSize = { width, height };
	}

	/** Moves every element and every connection point by the same offset. */
	translateContent(offset: XYPosition): void {
		if (offset.x === 0 && offset.y === 0) return;
		for (const element of this.getAllElements()) {
			element.position = {
				x: element.position.x + offset.x,
				y: element.position.y + offset.y,
			};
		}
		for (const connection of this.connections) {
			if (!connection.data?.points?.length) continue;
			connection.data = {
				...connection.data,
				points: connection.data.points.map(([x, y]) => [
					x + offset.x,
					y + offset.y,
				]),
			};
		}
	}

	getInitialSteps(): Step[] {
		return Object.values(this.steps).filter((s) =>
			StepHelper.isInitial(s.data),
		);
	}

	isMacroExpansion(): boolean {
		return this.role === "macro-expansion";
	}

	isEntryOrExitStep(elementId: string): boolean {
		const step = this.steps[elementId];
		return (
			this.isMacroExpansion() && !!step && StepHelper.isEntryOrExit(step.data)
		);
	}

	getEntryStep(): Step | undefined {
		return this.getMacroRoleStep("entry");
	}

	getExitStep(): Step | undefined {
		return this.getMacroRoleStep("exit");
	}

	private getMacroRoleStep(macroRole: StepMacroRole): Step | undefined {
		if (!this.isMacroExpansion()) return undefined;
		return Object.values(this.steps).find(
			(s) => s.data.macroRole === macroRole,
		);
	}

	getMacroSteps(): MacroStep[] {
		return Object.values(this.macroSteps);
	}

	/** The step or macro-step of that id, both being steps of the diagram. */
	getStepOrMacroStep(id: string): Step | MacroStep | undefined {
		return this.steps[id] ?? this.macroSteps[id];
	}

	/**
	 * Returns the step designated by the given number, or undefined when the number
	 * is empty or no step carries it.
	 */
	getStepByNumber(number: number | "" | null | undefined): Step | undefined {
		if (number === "" || number === null || number === undefined)
			return undefined;
		return Object.values(this.steps).find((s) => s.data.number === number);
	}

	/**
	 * Directed adjacency of the grafcet elements: one arc per connection, plus one from each
	 * source referral to the step it designates.
	 */
	getFlowGraph(programs: Record<string, Program>): Map<string, Set<string>> {
		const graph = new Map<string, Set<string>>();
		const addArc = (from: string, to: string) => {
			const successors = graph.get(from);
			if (successors) successors.add(to);
			else graph.set(from, new Set([to]));
		};
		for (const connection of this.connections)
			addArc(connection.source.id, connection.target.id);
		for (const referralId of Object.keys(this.stepsReferralsSources)) {
			const step = StepReferralSourceHelper.getReferredStep(
				referralId,
				this,
				programs,
			);
			if (step) addArc(referralId, step.id);
		}
		return graph;
	}

	/**
	 * Steps and macro-steps grouped by connected network of the flow graph, whatever the direction
	 * of the arcs. A step without any link forms its own network.
	 */
	getStepNetworks(programs: Record<string, Program>): (Step | MacroStep)[][] {
		const neighbors = new Map<string, string[]>();
		const link = (from: string, to: string) => {
			const list = neighbors.get(from);
			if (list) list.push(to);
			else neighbors.set(from, [to]);
		};
		for (const [from, successors] of this.getFlowGraph(programs)) {
			for (const to of successors) {
				link(from, to);
				link(to, from);
			}
		}

		const visited = new Set<string>();
		const networks: (Step | MacroStep)[][] = [];
		for (const startId of [
			...Object.keys(this.steps),
			...Object.keys(this.macroSteps),
		]) {
			if (visited.has(startId)) continue;
			visited.add(startId);
			const queue = [startId];
			const network: (Step | MacroStep)[] = [];
			for (let head = 0; head < queue.length; head++) {
				const step = this.getStepOrMacroStep(queue[head]);
				if (step) network.push(step);
				for (const next of neighbors.get(queue[head]) ?? []) {
					if (visited.has(next)) continue;
					visited.add(next);
					queue.push(next);
				}
			}
			networks.push(network);
		}
		return networks;
	}

	/**
	 * Get the connections that have the provided element id as source or target, regardless of the handle id
	 * @param elementId
	 * @returns
	 */
	getConnectionsByElementId(elementId: string): Connection[] {
		return this.connections.filter(
			(c) => c.source.id === elementId || c.target.id === elementId,
		);
	}

	getConnectionsByElementIdAndHandle(
		elementId: string,
		handle: string,
	): Connection[] {
		return this.connections.filter(
			(c) =>
				(c.source.id === elementId && c.source.handle === handle) ||
				(c.target.id === elementId && c.target.handle === handle),
		);
	}

	getConnectionsByElementIdAndHandleType(
		elementId: string,
		handleType: HandleType,
	): Connection[] {
		return this.connections.filter((c) => c[handleType].id === elementId);
	}

	/**
	 * Get a map of all the elements of the grafcet, with their type as key, and the elements list as value
	 * @returns
	 */
	getTypeToElementsMap(): Record<ElementType, Element<any>[]> {
		return Object.fromEntries(
			ELEMENT_TYPES_ENTRIES.map(([type, { collection }]) => [
				type,
				Object.values(this.getCollection(collection)),
			]),
		) as Record<ElementType, Element<any>[]>;
	}

	/**
	 * Collection portant un type d'élément, indexée par id (voir le commentaire de classe).
	 */
	private getCollection(collection: string): Record<string, Element<any>> {
		return (this as unknown as Record<string, Record<string, Element<any>>>)[
			collection
		];
	}

	/**
	 * Get all the elements of the grafcet in a single list
	 * @returns
	 */
	getAllElements(): Element<any>[] {
		const allElements: Element<any>[] = [];
		for (const [, { collection }] of ELEMENT_TYPES_ENTRIES) {
			allElements.push(...Object.values(this.getCollection(collection)));
		}
		return allElements;
	}

	isEmpty(): boolean {
		return this.getAllElements().length === 0;
	}

	/** A blank grafcet is a page to draw on, not an incomplete program. An expansion is one as soon
	 * as it exists: its macro-step relies on its entry and exit steps. */
	isSkippedWhenEmpty(): boolean {
		return !this.isMacroExpansion();
	}

	/** An expansion follows the execution of the grafcet holding its macro-step. */
	canBeExcludedFromExecution(): boolean {
		return !this.isMacroExpansion();
	}

	/**
	 * An expansion is executed when an executed program holds a macro-step linked to it, whatever
	 * its own flag.
	 */
	isExecutedAmong(programs: Record<string, Program>): boolean {
		if (!this.isMacroExpansion()) return super.isExecutedAmong(programs);
		const visited = new Set<string>();
		const isReached = (expansion: Grafcet): boolean => {
			visited.add(expansion.id);
			return MacroStepHelper.getOwners(expansion.id, programs).some(
				({ grafcet }) =>
					grafcet.isMacroExpansion()
						? !visited.has(grafcet.id) && isReached(grafcet)
						: !grafcet.excludedFromExecution,
			);
		};
		return isReached(this);
	}

	getElementsByType<T extends Element<any>>(type: ElementType): T[] {
		return Object.values(
			this.getCollection(ELEMENT_COLLECTIONS[type].collection),
		) as T[];
	}

	getElementByIdAndType<T extends Element<any>>(
		id: string,
		type: ElementType,
	): T | undefined {
		return this.getCollection(ELEMENT_COLLECTIONS[type].collection)[id] as
			T | undefined;
	}

	getElementById<T extends Element<any>>(id: string): T | undefined {
		for (const [, { collection }] of ELEMENT_TYPES_ENTRIES) {
			const found = this.getCollection(collection)[id];
			if (found) return found as T;
		}
		return undefined;
	}

	addElements(
		elements: {
			type: ElementType;
			id: string;
			data: any;
			position: XYPosition;
			size?: Dimensions;
		}[],
	): void {
		elements.forEach(({ type, id, data, position, size }) => {
			const group = this.getCollection(ELEMENT_COLLECTIONS[type].collection);
			const elementClass = GRAFCET_ELEMENT_CLASSES[type];
			const element = new elementClass(
				id,
				structuredClone(data),
				position,
				structuredClone(size ?? elementClass.DEFAULT_DIMENSIONS),
			);
			if (!group[element.id]) {
				group[element.id] = element;
			}
		});
	}

	updateElements(
		elements: {
			type: ElementType;
			id: string;
			data?: any;
			position?: XYPosition;
			size?: Dimensions;
		}[],
	): void {
		elements.forEach(({ type, id, data, position, size }) => {
			const element = this.getCollection(ELEMENT_COLLECTIONS[type].collection)[
				id
			];
			if (element) {
				if (data) element.updateData(data);
				if (position) element.position = position;
				if (size) element.updateSize(size);
			}
		});
	}

	removeElements(elements: { type: ElementType; id: string }[]): void {
		elements.forEach(({ type, id }) => {
			delete this.getCollection(ELEMENT_COLLECTIONS[type].collection)[id];
			// Remove related connections
			const relatedConnections = this.connections.filter(
				(c) => c.source.id === id || c.target.id === id,
			);
			this.removeConnections(
				relatedConnections.map((c) => ({
					sourceId: c.source.id,
					targetId: c.target.id,
				})),
			);
		});
	}

	getConnection(sourceId: string, targetId: string): Connection | undefined {
		return this.connections.find(
			(c) => c.source.id === sourceId && c.target.id === targetId,
		);
	}

	addConnections(connections: Connection[]): void {
		// Check if connection elements exist, the source and the target
		connections.forEach((connection) => {
			const sourceExists = !!this.getElementByIdAndType(
				connection.source.id,
				connection.source.type,
			);
			const targetExists = !!this.getElementByIdAndType(
				connection.target.id,
				connection.target.type,
			);
			if (!sourceExists) {
				throw new Error(
					`Connection 'source' element missing: type=${connection.source.type}, id=${connection.source.id}`,
				);
			}
			if (!targetExists) {
				throw new Error(
					`Connection 'target' element missing: type=${connection.target.type}, id=${connection.target.id}`,
				);
			}
			if (
				sourceExists &&
				targetExists &&
				!this.connections.find(
					(c) =>
						c.source.id === connection.source.id &&
						c.target.id === connection.target.id,
				)
			) {
				this.connections.push(connection);
			}
		});
	}

	/**
	 * Replace the connections with the same source and target ids with the provided ones, if they exist.
	 * If a connection doesn't exist, it will be ignored
	 * @param connections
	 */
	updateConnections(connections: Connection[]): void {
		connections.forEach((connection) => {
			const index = this.connections.findIndex(
				(c) =>
					c.source.id === connection.source.id &&
					c.target.id === connection.target.id,
			);
			if (index !== -1) {
				this.connections[index] = connection;
			}
		});
	}

	removeConnections(
		connections: {
			sourceId: string;
			targetId: string;
		}[],
	): void {
		connections.forEach((connection) => {
			const index = this.connections.findIndex(
				(c) =>
					c.source.id === connection.sourceId &&
					c.target.id === connection.targetId,
			);
			if (index !== -1) {
				this.connections.splice(index, 1);
			}
		});
	}

	/**
	 * Rewrites the identifiers used in every expression of the grafcet.
	 * Used when variables are renamed, so that the expressions referencing them stay valid.
	 *
	 * Only expressions that are actually *code* are rewritten: a TEXT action holds free
	 * descriptive text, not an expression, and must never be touched — renaming a variable
	 * `moteur` must not turn the label "moteur en marche" into "pompe en marche".
	 *
	 * @param renames Map of old identifier name → new identifier name
	 * @param dialect Dialect of the expressions, so that keywords are not mistaken for identifiers
	 */
	renameVariableReferences(
		renames: Record<string, string>,
		dialect: Dialect,
	): void {
		if (Object.keys(renames).length === 0) return;

		Object.values(this.transitions).forEach((transition) => {
			transition.data.expression = IdentifierRenamer.rename(
				transition.data.expression,
				renames,
				dialect,
			);
		});

		Object.values(this.actions).forEach((action) => {
			if (action.data.type === ActionType.TEXT) return;
			action.data.expression = IdentifierRenamer.rename(
				action.data.expression,
				renames,
				dialect,
			);
		});
	}

	/**
	 * Makes the expressions and the referrals follow renumbered steps or macros. Actions of type
	 * TEXT are left alone, as for a renamed variable.
	 */
	followStepNumberChanges(changes: StepNumberChange[], dialect: Dialect): void {
		if (changes.length === 0) return;
		this.renameVariableReferences(
			StepNumberChangeHelper.toMnemonicRenames(changes),
			dialect,
		);
		StepNumberChangeHelper.renumberReferrals(this, changes);
	}

	/** The step activity variables (`Xn`) are deliberately left free for user variables. */
	claimsMnemonic(): boolean {
		return false;
	}

	/**
	 * Traduit les mots-clés des expressions d'un dialecte vers un autre.
	 * Comme pour le renommage, une action TEXT porte du texte descriptif et non du code :
	 * elle n'est jamais touchée.
	 */
	translateExpressionsKeywords(from: Dialect, to: Dialect): void {
		Object.values(this.transitions).forEach((transition) => {
			transition.data.expression = KeywordTranslator.translate(
				transition.data.expression,
				from,
				to,
			);
		});
		Object.values(this.actions).forEach((action) => {
			if (action.data.type === ActionType.TEXT) return;
			action.data.expression = KeywordTranslator.translate(
				action.data.expression,
				from,
				to,
			);
		});
	}

	copy(): Grafcet {
		const newGrafcet = Object.assign(new Grafcet(this.id, this.name), this);
		for (const [, { collection }] of ELEMENT_TYPES_ENTRIES) {
			newGrafcet.setCollection(
				collection,
				Object.fromEntries(
					Object.entries(this.getCollection(collection)).map(
						([id, element]) => [id, element.copy()],
					),
				),
			);
		}
		newGrafcet.connections = this.connections.map((c) => c.copy());
		return newGrafcet;
	}

	/**
	 * Gives every element and connection a new id, the links being kept. Meant for a copy: the
	 * grafcet is changed in place.
	 *
	 * @returns The new id of each element, by previous id.
	 */
	regenerateIds(createId: () => string): Map<string, string> {
		const ids = new Map<string, string>();
		for (const [, { collection }] of ELEMENT_TYPES_ENTRIES) {
			this.setCollection(
				collection,
				Object.fromEntries(
					Object.values(this.getCollection(collection)).map((element) => {
						const id = createId();
						ids.set(element.id, id);
						element.id = id;
						return [id, element];
					}),
				),
			);
		}
		for (const connection of this.connections) {
			connection.id = createId();
			for (const side of [connection.source, connection.target])
				side.id = ids.get(side.id) ?? side.id;
		}
		return ids;
	}

	private setCollection(
		collection: string,
		elements: Record<string, Element<any>>,
	): void {
		(this as unknown as Record<string, Record<string, Element<any>>>)[
			collection
		] = elements;
	}

	static createFromJSON(json: string): Grafcet {
		const jsonParsed = JSON.parse(json);
		const grafcet = Object.assign(new Grafcet("", ""), jsonParsed);
		for (const [, { collection, schema }] of ELEMENT_TYPES_ENTRIES) {
			grafcet.setCollection(
				collection,
				Object.fromEntries(
					Object.entries(jsonParsed[collection] ?? {}).map(([id, raw]) => [
						id,
						(schema as any).createFromJSON(JSON.stringify(raw)),
					]),
				),
			);
		}
		grafcet.connections = (jsonParsed.connections ?? []).map((c: unknown) =>
			Connection.createFromJSON(JSON.stringify(c)),
		);
		return grafcet;
	}
}
