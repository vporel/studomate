import { Dialect } from "@/expression-language/dialect.enum";
import IdentifierRenamer from "@/expression-language/identifier-renamer";
import KeywordTranslator from "@/expression-language/keyword-translator";
import Program, { ProgramType } from "@/schemas/program/program.schema";
import Action, { ActionType } from "./action.schema";
import Comment from "./comment.schema";
import Connection, { HandleType } from "./connection.schema";
import Element, { ElementType } from "./element.schema";
import JunctionAndEnd from "./junction-and-end.schema";
import JunctionAndStart from "./junction-and-start.schema";
import JunctionOrEnd from "./junction-or-end.schema";
import JunctionOrStart from "./junction-or-start.schema";
import { Dimensions, XYPosition } from "./shared-types";
import StepReferralSource from "./step-referral-source.schema";
import StepReferralTarget from "./step-referral-target.schema";
import StepHelper from "./helpers/step.helper";
import StepReferralSourceHelper from "./helpers/step-referral-source.helper";
import Step from "./step.schema";
import Transition from "./transition.schema";

/** Nom par défaut d'un GRAFCET construit sans nom explicite (voir `GrafcetBuilder`) — distinct de
 * `GRAFCET_NAME_LABEL`, propre à la création d'un nouveau GRAFCET depuis l'UI. */
export const DEFAULT_GRAFCET_NAME = "Sans titre";

/** Base du nom auto-généré ("Grafcet_1", "Grafcet_2"...) à la création — voir
 * `Project.nextProgramName`. */
export const GRAFCET_NAME_LABEL = "Grafcet";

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
} as const satisfies Record<ElementType, { collection: string; schema: any }>;

const ELEMENT_TYPES_ENTRIES = Object.entries(ELEMENT_COLLECTIONS) as [
	ElementType,
	(typeof ELEMENT_COLLECTIONS)[ElementType],
][];

export const elementsSchemasClasses: Record<ElementType, any> =
	Object.fromEntries(
		ELEMENT_TYPES_ENTRIES.map(([type, { schema }]) => [type, schema]),
	) as Record<ElementType, any>;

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

	steps: Record<string, Step> = {};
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

	getInitialSteps(): Step[] {
		return Object.values(this.steps).filter((s) =>
			StepHelper.isInitial(s.data),
		);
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
	getFlowGraph(): Map<string, Set<string>> {
		const graph = new Map<string, Set<string>>();
		const addArc = (from: string, to: string) => {
			const successors = graph.get(from);
			if (successors) successors.add(to);
			else graph.set(from, new Set([to]));
		};
		for (const connection of this.connections)
			addArc(connection.source.id, connection.target.id);
		for (const referralId of Object.keys(this.stepsReferralsSources)) {
			const step = StepReferralSourceHelper.getReferredStep(referralId, this);
			if (step) addArc(referralId, step.id);
		}
		return graph;
	}

	/**
	 * Steps grouped by connected network of the flow graph, whatever the direction of the arcs.
	 * A step without any link forms its own network.
	 */
	getStepNetworks(): Step[][] {
		const neighbors = new Map<string, string[]>();
		const link = (from: string, to: string) => {
			const list = neighbors.get(from);
			if (list) list.push(to);
			else neighbors.set(from, [to]);
		};
		for (const [from, successors] of this.getFlowGraph()) {
			for (const to of successors) {
				link(from, to);
				link(to, from);
			}
		}

		const visited = new Set<string>();
		const networks: Step[][] = [];
		for (const startId of Object.keys(this.steps)) {
			if (visited.has(startId)) continue;
			visited.add(startId);
			const queue = [startId];
			const network: Step[] = [];
			for (let head = 0; head < queue.length; head++) {
				const step = this.steps[queue[head]];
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

	/** A blank grafcet is a page to draw on, not an incomplete program. */
	isSkippedWhenEmpty(): boolean {
		return true;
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
			const elementClass = elementsSchemasClasses[type];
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
