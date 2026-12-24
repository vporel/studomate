import PageResizeCommand from "@/schemas/grafcet/commands/page-resize.command";
import type { PageResize } from "@/ui/utils/grafcet/grafcet-page-resize";
import JunctionHelper from "@/schemas/grafcet/helpers/junction.helper";
import { clamp } from "@/lib/number";
import Grafcet, {
	GRAFCET_ELEMENT_CLASSES,
} from "@/schemas/grafcet/grafcet.schema";
import EdgesFactory from "../factories/edges.factory";
import NodesFactory from "../factories/nodes.factory";
import ConnectionsAddCommand from "@/schemas/grafcet/commands/connections-add.command";
import ElementsAddCommand from "@/schemas/grafcet/commands/elements-add.command";
import ElementsUpdateCommand from "@/schemas/grafcet/commands/elements-update.command";
import computeBranchInsertion from "@/ui/utils/grafcet/junction-branch-insertion";
import computeAutoConnections, {
	AutoConnection,
} from "@/ui/utils/grafcet/grafcet-auto-connect";
import { bottom } from "@/ui/utils/grafcet/grafcet-geometry";
import getFollowers from "@/ui/utils/grafcet/grafcet-followers";
import getMovedConnections from "@/ui/utils/grafcet/grafcet-moved-connections";
import Connection from "@/schemas/grafcet/connection.schema";
import Action, {
	ACTION_HANDLE_TARGET_PREDECESSOR,
} from "@/schemas/grafcet/action.schema";
import Step, {
	type StepData,
	STEP_HANDLE_SOURCE_SUCCESSOR,
	STEP_HANDLE_TARGET_PREDECESSOR,
} from "@/schemas/grafcet/step.schema";
import Transition, {
	TRANSITION_HANDLE_SOURCE_SUCCESSOR,
	TRANSITION_HANDLE_TARGET_PREDECESSOR,
} from "@/schemas/grafcet/transition.schema";
import ConnectionBuilder from "@/schemas/grafcet/builders/connection.builder";
import StepHelper from "@/schemas/grafcet/helpers/step.helper";
import MacroStepHelper from "@/schemas/grafcet/helpers/macro-step.helper";
import MacroNumberSetCommand from "../commands/macro-number-set.command";
import StepNumberChangeCommand from "../commands/step-number-change.command";
import StepNumberChangeHelper, {
	type StepNumberChange,
} from "@/schemas/grafcet/helpers/step-number-change.helper";
import TransitionHelper from "@/schemas/grafcet/helpers/transition.helper";
import GrafcetElement, {
	JUNCTION_TYPES,
} from "@/schemas/grafcet/element.schema";
import { Dimensions, XYPosition } from "@/schemas/grafcet/shared-types";
import Junction, { JunctionData } from "@/schemas/grafcet/junction.schema";
import { normalizeJunctionGeometry } from "@/schemas/grafcet/junction-geometry";
import { createRandomId } from "@/ids";
import type {
	GrafcetEdgeType,
	GrafcetNodeType,
} from "@/ui/components/grafcet/flow/grafcet-nodes-definitions";
import {
	getGrafcetPageExtent,
	grafcetConnectionFromXYFlowConnectionOrEdge,
} from "@/ui/utils/grafcet/grafcet-utils";
import {
	applyEdgeChanges,
	applyNodeChanges,
	EdgeChange,
	NodeChange,
	NodePositionChange,
	Connection as XYFlowConnection,
} from "@xyflow/react";
import ConnectionsCommandsFactory from "../factories/connections-commands.factory";
import ElementsCommandsFactory from "../factories/elements-commands.factory";
import {
	GrafcetStoreGetFunction,
	GrafcetStoreSetFunction,
} from "../grafcet.store";

/** Vertical gap, in px, between a step and the transition below it (or the reverse) when added from the context menu. */
const STEP_TRANSITION_GAP = 10;

export default class GrafcetWorkflowManager {
	private setStoreState: GrafcetStoreSetFunction;
	private getStoreState: GrafcetStoreGetFunction;

	constructor(
		setStoreState: GrafcetStoreSetFunction,
		getStoreState: GrafcetStoreGetFunction,
	) {
		this.setStoreState = setStoreState;
		this.getStoreState = getStoreState;
	}

	handleNodesChange(changes: NodeChange<GrafcetNodeType>[]): void {
		const grafcet = this.getStoreState().grafcet;
		const isJunction = (id: string) =>
			JUNCTION_TYPES.includes(
				grafcet.getElementById(id)?.type as (typeof JUNCTION_TYPES)[number],
			);
		//The remove operation is handled by onNodesAndEdgesRemove.
		//Les changements de dimensions d'une jonction sont ignorés : sa largeur est portée par
		//le domaine (pilotée par les branches extrêmes), jamais mesurée par React Flow.
		const acceptedChanges = changes.filter(
			(change) =>
				change.type !== "remove" &&
				!(change.type === "dimensions" && isJunction(change.id)),
		);
		const { changes: placedChanges, connections: autoConnections } =
			this.placeFinishedMove(acceptedChanges, grafcet);
		const changesToAccept = this.withFollowers(placedChanges, grafcet);
		const newNodes = applyNodeChanges(changesToAccept, [
			...this.getStoreState().nodes,
		]);
		const movedConnections = getMovedConnections(changesToAccept, grafcet);
		this.setStoreState((state) => ({
			nodes: newNodes,
			...(movedConnections.length > 0 && {
				edges: withConnectionsData(state.edges, movedConnections),
			}),
		}));
		//Execute commands on for some changes types
		//The others types are handled by other methods
		//If the changes contain a resizing change with resizing true
		//we don't execute the position change command, because the position will be updated during the resizing and we want to avoid creating unnecessary commands
		if (changesToAccept.some((c) => c.type === "dimensions" && c.resizing))
			return;
		const { commands } = ElementsCommandsFactory.onNodeChange(
			changesToAccept,
			grafcet,
		);
		const isMoveFinished = changesToAccept.some(
			(c) => c.type === "position" && !c.dragging,
		);
		this.getStoreState().commandsStackManager.executeOperation([
			...commands,
			...(isMoveFinished
				? ConnectionsCommandsFactory.onConnectionsMove(
						movedConnections,
						grafcet,
					).commands
				: []),
			...(autoConnections.length > 0
				? [new ConnectionsAddCommand(autoConnections)]
				: []),
		]);
	}

	/**
	 * When a single node comes to rest next to a compatible one, returns the changes with its final
	 * position corrected and the links to create. A multiple selection moves as a block, so none of
	 * its nodes is linked.
	 */
	private placeFinishedMove(
		changes: NodeChange<GrafcetNodeType>[],
		grafcet: Grafcet,
	): { changes: NodeChange<GrafcetNodeType>[]; connections: Connection[] } {
		const unchanged = { changes, connections: [] };
		const finalPositions = changes.filter(
			(c): c is NodePositionChange =>
				c.type === "position" && !c.dragging && !!c.position,
		);
		if (finalPositions.length !== 1) return unchanged;
		const moved = finalPositions[0];
		const element = grafcet.getElementById(moved.id);
		if (
			!element ||
			(element.position.x === moved.position!.x &&
				element.position.y === moved.position!.y)
		)
			return unchanged;
		const placement = computeAutoConnections(
			{
				id: moved.id,
				type: element.type,
				position: moved.position!,
				size: element.size,
			},
			grafcet,
		);
		if (placement.connections.length === 0) return unchanged;
		return {
			changes: changes.map((c) =>
				c === moved ? { ...moved, position: placement.position } : c,
			),
			connections: this.buildConnections(placement.connections),
		};
	}

	/**
	 * Adds to the changes the moves of the elements tied to a moved one. While it is dragged, the
	 * ones that follow it (see `getFollowers`) move by its displacement on their axis; alignment is
	 * evaluated on the live positions, so an element starts following as soon as it is aligned.
	 * When it is released, every tied element is saved at its live position (plus the last
	 * displacement for the ones that follow), so that the whole move is a single operation. An
	 * element that moves by itself in the same change (it is selected too) is left alone.
	 */
	private withFollowers(
		changes: NodeChange<GrafcetNodeType>[],
		grafcet: Grafcet,
	): NodeChange<GrafcetNodeType>[] {
		const currentNodes = this.getStoreState().nodes;
		const nodePosition = (id: string) =>
			currentNodes.find((n) => n.id === id)?.position;
		const livePosition = (element: GrafcetElement<any>) =>
			nodePosition(element.id) ?? element.position;
		const movedIds = new Set(
			changes.filter((c) => c.type === "position").map((c) => c.id),
		);
		const followerChanges: NodePositionChange[] = [];
		for (const change of changes) {
			if (change.type !== "position" || !change.position) continue;
			const moved = grafcet.getElementById(change.id);
			if (!moved) continue;
			const followers = getFollowers(moved, grafcet, livePosition);
			if (followers.length === 0) continue;
			const from = livePosition(moved);
			const dx = change.position.x - from.x;
			const dy = change.position.y - from.y;
			if (dx === 0 && dy === 0 && change.dragging) continue;
			for (const { element, axis, follows } of followers) {
				if (movedIds.has(element.id)) continue;
				if (!follows && change.dragging) continue;
				const base = livePosition(element);
				const [, [extentRight, extentBottom]] = getGrafcetPageExtent(
					grafcet.getPageSize(),
				);
				const maxX = extentRight - element.size.width;
				const maxY = extentBottom - element.size.height;
				followerChanges.push({
					type: "position",
					id: element.id,
					dragging: change.dragging,
					position: {
						x: follows && axis === "x" ? clamp(base.x + dx, 0, maxX) : base.x,
						y: follows && axis === "y" ? clamp(base.y + dy, 0, maxY) : base.y,
					},
				});
			}
		}
		return followerChanges.length > 0
			? [...changes, ...followerChanges]
			: changes;
	}

	private buildConnections(autoConnections: AutoConnection[]): Connection[] {
		return autoConnections.map((c) =>
			new ConnectionBuilder()
				.id(createRandomId())
				.source(c.source.type, c.source.id, c.source.handle)
				.target(c.target.type, c.target.id, c.target.handle)
				.build(),
		);
	}

	addNodes(newNodes: GrafcetNodeType[]): void {
		this.addNodesAndEdges(newNodes, []);
	}

	/**
	 * A new macro-step comes with its expansion.
	 *
	 * @returns The node to add, null when its expansion cannot be created.
	 */
	private withMacroExpansion(node: GrafcetNodeType): GrafcetNodeType | null {
		if (node.type !== "macro-step" || node.data.expansionId) return node;
		const expansionId = this.getStoreState().macroExpansions.create();
		return expansionId
			? { ...node, data: { ...node.data, expansionId } }
			: null;
	}

	/** Without any effect when the project has no such expansion. */
	setMacroNumber(expansionId: string, macroNumber: number | ""): void {
		const { macroExpansions, commandsStackManager } = this.getStoreState();
		const expansion = MacroStepHelper.getExpansion(
			{ expansionId },
			macroExpansions.getPrograms(),
		);
		if (!expansion) return;
		commandsStackManager.executeOperation([
			new MacroNumberSetCommand({
				expansionId,
				previousNumber: expansion.macroNumber,
				number: macroNumber,
				write: macroExpansions.setMacroNumber,
			}),
			...this.renumberCommands(
				StepNumberChangeHelper.forMacro(
					expansion,
					macroNumber,
					macroExpansions.getPrograms(),
				),
			),
		]);
	}

	private renumberCommands(
		changes: StepNumberChange[],
	): StepNumberChangeCommand[] {
		if (changes.length === 0) return [];
		const { macroExpansions, getDialect } = this.getStoreState();
		return [
			new StepNumberChangeCommand({
				changes,
				dialect: getDialect(),
				write: macroExpansions.followStepNumberChanges,
			}),
		];
	}

	/**
	 * Adds an element dropped from the toolbar, together with the links to its adjacent elements,
	 * as a single undoable operation.
	 */
	addDroppedNode(droppedNode: GrafcetNodeType): void {
		const node = this.withMacroExpansion(droppedNode);
		if (!node) return;
		const state = this.getStoreState();
		const defaultSize = GRAFCET_ELEMENT_CLASSES[node.type].DEFAULT_DIMENSIONS;
		const placement = computeAutoConnections(
			{
				id: node.id,
				type: node.type,
				position: node.position,
				size: {
					width: node.width ?? defaultSize.width,
					height: node.height ?? defaultSize.height,
				},
			},
			state.grafcet,
		);
		const { commands, nodesToAdd } = ElementsCommandsFactory.onNodesAdd(
			[{ ...node, position: placement.position }],
			state.grafcet,
			state.nodes,
			state.macroExpansions.getPrograms(),
		);
		if (nodesToAdd.length === 0) return;
		const connections = this.buildConnections(placement.connections);
		state.commandsStackManager.executeOperation(
			connections.length > 0
				? [...commands, new ConnectionsAddCommand(connections)]
				: commands,
		);
	}

	/**
	 * Adds an action to a step. Without any action yet, it is linked to the step and placed to its
	 * right (x + 80); otherwise it is chained after the last action of the chain of the rightmost
	 * action, flush against that rightmost action.
	 */
	addActionToStep(stepId: string): void {
		const grafcet = this.getStoreState().grafcet;
		const step = grafcet.getElementById(stepId);
		if (!step || step.type !== "step") return;

		const position = StepHelper.getNextActionPosition(stepId, grafcet);
		const source = StepHelper.getNextActionLinkSource(stepId, grafcet);

		const actionId = createRandomId();
		const connection = new ConnectionBuilder()
			.id(createRandomId())
			.source(source.type, source.id, source.handle)
			.target("action", actionId, ACTION_HANDLE_TARGET_PREDECESSOR)
			.build();

		this.getStoreState().commandsStackManager.executeOperation([
			new ElementsAddCommand([
				{
					type: "action",
					id: actionId,
					data: Action.generateDefaultData(),
					position,
					size: { ...Action.DEFAULT_DIMENSIONS },
				},
			]),
			new ConnectionsAddCommand([connection]),
		]);
	}

	/**
	 * Ajoute une transition sous une étape (même x, à STEP_TRANSITION_GAP du bas de l'étape) et crée la connexion étape → transition.
	 * Sans effet si l'étape a déjà un élément aval.
	 */
	addTransitionAfterStep(stepId: string): void {
		const grafcet = this.getStoreState().grafcet;
		const step = grafcet.getElementById(stepId);
		if (
			!step ||
			(step.type !== "step" && step.type !== "macro-step") ||
			StepHelper.hasSuccessor(stepId, grafcet)
		)
			return;

		const transitionId = createRandomId();
		this.getStoreState().commandsStackManager.executeOperation([
			new ElementsAddCommand([
				{
					type: "transition",
					id: transitionId,
					data: Transition.generateDefaultData(),
					position: {
						x: step.position.x,
						y: bottom(step) + STEP_TRANSITION_GAP,
					},
					size: { ...Transition.DEFAULT_DIMENSIONS },
				},
			]),
			new ConnectionsAddCommand([
				new ConnectionBuilder()
					.id(createRandomId())
					.source(step.type, stepId, STEP_HANDLE_SOURCE_SUCCESSOR)
					.target(
						"transition",
						transitionId,
						TRANSITION_HANDLE_TARGET_PREDECESSOR,
					)
					.build(),
			]),
		]);
	}

	/**
	 * Ajoute une étape sous une transition (même x, à STEP_TRANSITION_GAP du bas de la transition) et crée la connexion transition → étape.
	 * Sans effet si la transition a déjà un élément aval.
	 */
	addStepAfterTransition(transitionId: string): void {
		const grafcet = this.getStoreState().grafcet;
		const transition = grafcet.getElementById(transitionId);
		if (
			!transition ||
			transition.type !== "transition" ||
			TransitionHelper.hasSuccessor(transitionId, grafcet)
		)
			return;

		const stepId = createRandomId();
		this.getStoreState().commandsStackManager.executeOperation([
			new ElementsAddCommand([
				{
					type: "step",
					id: stepId,
					data: {
						...Step.generateDefaultData(),
						number: StepHelper.getNextAvailableNumber(
							grafcet,
							this.getStoreState().macroExpansions.getPrograms(),
						),
					},
					position: {
						x: transition.position.x,
						y: bottom(transition) + STEP_TRANSITION_GAP,
					},
					size: { ...Step.DEFAULT_DIMENSIONS },
				},
			]),
			new ConnectionsAddCommand([
				new ConnectionBuilder()
					.id(createRandomId())
					.source(
						"transition",
						transitionId,
						TRANSITION_HANDLE_SOURCE_SUCCESSOR,
					)
					.target("step", stepId, STEP_HANDLE_TARGET_PREDECESSOR)
					.build(),
			]),
		]);
	}

	/**
	 *
	 * @param nodeId
	 * @param newData
	 * @param project The calling component should provide the project data in other to perform validations (using project variables for examble)
	 * @returns
	 */
	updateNodeData(
		nodeId: string,
		newData:
			| Partial<GrafcetNodeType["data"]>
			| ((
					prevData: GrafcetNodeType["data"],
			  ) => Partial<GrafcetNodeType["data"]>),
		options?: { edgesToDelete?: string[] },
	): void {
		const grafcet = this.getStoreState().grafcet;
		const { commands, nodeDataToUpdate } =
			ElementsCommandsFactory.onNodeDataChange(
				nodeId,
				newData,
				grafcet,
				this.getStoreState().getDialect(),
			);
		if (!nodeDataToUpdate) return;
		const element = grafcet.getElementById(nodeId);
		if (element?.type === "step" && "number" in nodeDataToUpdate) {
			commands.push(
				...this.renumberCommands(
					StepNumberChangeHelper.forStep(
						element.data as StepData,
						nodeDataToUpdate as StepData,
						grafcet,
						this.getStoreState().macroExpansions.getPrograms(),
					),
				),
			);
		}
		if (options?.edgesToDelete) {
			commands.push(
				...ConnectionsCommandsFactory.onEdgesRemove(
					options.edgesToDelete,
					grafcet,
				).commands,
			);
		}
		this.getStoreState().commandsStackManager.executeOperation(commands);
	}

	deleteNodes(nodesIds: string[]): void {
		this.deleteNodesAndEdges(nodesIds, []);
	}

	handleNewConnection(connection: XYFlowConnection): void {
		const viewManager = this.getStoreState().viewManager;
		//Seule opération de ce manager à déréférencer réellement l'instance React Flow
		//(géométrie de la connexion). Elle ne peut venir que d'un geste sur le flow monté.
		viewManager.throwErrorIfNotReady();
		const connectionId = createRandomId();
		const grafcetConnection = grafcetConnectionFromXYFlowConnectionOrEdge(
			viewManager.rfInstance!,
			connection,
			connectionId,
		)!;
		this.getStoreState().commandsStackManager.executeOperation([
			new ConnectionsAddCommand([grafcetConnection]),
		]);
	}

	handleEdgesChange(changes: EdgeChange<GrafcetEdgeType>[]): void {
		//We filter the changes
		//The remove operation is handle by the method onNodesAndEdgesRemove
		const changesToAccept = changes.filter((change) => change.type != "remove");
		this.setStoreState(() => ({
			edges: applyEdgeChanges(changesToAccept, this.getStoreState().edges),
		}));
	}

	addEdges(newEdges: GrafcetEdgeType[]): void {
		this.addNodesAndEdges([], newEdges);
	}

	updateEdgeData(
		edgeId: string,
		newData:
			| Partial<GrafcetEdgeType["data"]>
			| ((
					prevData: GrafcetEdgeType["data"],
			  ) => Partial<GrafcetEdgeType["data"]>),
	): void {
		const grafcet = this.getStoreState().grafcet;
		const { commands } = ConnectionsCommandsFactory.onEdgeDataChange(
			edgeId,
			newData,
			grafcet,
			this.getStoreState().edges,
		);
		this.getStoreState().commandsStackManager.executeOperation(commands);
	}

	deleteEdges(edgeIds: string[]): void {
		this.deleteNodesAndEdges([], edgeIds);
	}

	addNodesAndEdges(
		newNodes: GrafcetNodeType[],
		newEdges: GrafcetEdgeType[],
	): void {
		const nodes = newNodes.flatMap(
			(node) => this.withMacroExpansion(node) ?? [],
		);
		const grafcet = this.getStoreState().grafcet;
		const { commands: nodesCommands, nodesToAdd } =
			ElementsCommandsFactory.onNodesAdd(
				nodes,
				grafcet,
				this.getStoreState().nodes,
				this.getStoreState().macroExpansions.getPrograms(),
			);
		const { commands: edgesCommands } = ConnectionsCommandsFactory.onEdgesAdd(
			newEdges,
			nodesToAdd,
			grafcet,
			this.getStoreState().edges,
		);
		this.getStoreState().commandsStackManager.executeOperation([
			...nodesCommands,
			...edgesCommands,
		]);
	}

	deleteNodesAndEdges(nodesIds: string[], edgesIds: string[]): void {
		const grafcet = this.getStoreState().grafcet;
		//The entry and exit steps of an expansion stay as long as it does
		const removableIds = nodesIds.filter(
			(id) => !grafcet.isEntryOrExitStep(id),
		);
		const {
			commands: commandsFromNodes,
			edgesIdsToDelete: list1EdgesIdsToDelete,
		} = ElementsCommandsFactory.onNodesRemove(
			removableIds,
			grafcet,
			this.getStoreState().nodes,
		);
		const { commands: commandsFromEdges } =
			ConnectionsCommandsFactory.onEdgesRemove(
				edgesIds.filter((id) => !list1EdgesIdsToDelete.includes(id)),
				grafcet,
			);
		this.getStoreState().commandsStackManager.executeOperation([
			...commandsFromNodes,
			...commandsFromEdges,
		]);
	}

	/**
	 * Adopts a grafcet rewritten outside of this store, typically by a project-level command
	 * (renaming a variable rewrites the expressions referencing it).
	 *
	 * Same mechanism as the commands stack: the view is recomputed from the grafcet, which
	 * preserves the selection and the identity of the untouched nodes.
	 *
	 * No command is pushed on the grafcet stack: the operation is already undoable as a
	 * whole through the project command that triggered it.
	 */
	/** Le grafcet actuellement détenu par ce store. */
	getGrafcet(): Grafcet {
		return this.getStoreState().grafcet;
	}

	adoptGrafcet(grafcet: Grafcet): void {
		this.setStoreState((state) => ({
			grafcet,
			nodes: NodesFactory.syncNodes(state.nodes, grafcet),
			edges: EdgesFactory.syncEdges(state.edges, grafcet),
		}));
	}

	//Specific methods for junction management

	/**
	 * Aperçu du déplacement d'un pin de jonction pendant le glisser : patche la vue
	 * sans toucher le grafcet ni pousser de commande. Le glisser complet est validé
	 * en une seule commande via `updateNodeData` au relâchement de la souris.
	 */
	previewJunctionBarPosition(
		nodeId: string,
		patch: Partial<JunctionData>,
		geometry?: { x?: number; width?: number },
	): void {
		this.setStoreState((state) => ({
			nodes: state.nodes.map((node) =>
				node.id === nodeId
					? ({
							...node,
							data: { ...node.data, ...patch },
							...(geometry?.x != null
								? { position: { ...node.position, x: geometry.x } }
								: {}),
							...(geometry?.width != null ? { width: geometry.width } : {}),
						} as GrafcetNodeType)
					: node,
			),
		}));
	}

	private getJunctionOrThrow(nodeId: string): Junction {
		const element =
			this.getStoreState().grafcet.getElementById<Junction>(nodeId);
		if (!element) throw new Error("Element with id " + nodeId + " not found");
		if (
			!JUNCTION_TYPES.includes(element.type as (typeof JUNCTION_TYPES)[number])
		)
			throw new Error("Element with id " + nodeId + " is not a junction");
		return element;
	}

	private junctionUpdate(
		element: Junction,
		next: {
			data: JunctionData;
			position: XYPosition;
			size: Dimensions;
		},
	) {
		return {
			type: element.type,
			id: element.id,
			data: next.data,
			previousData: element.data,
			position: next.position,
			previousPosition: element.position,
			size: next.size,
			previousSize: element.size,
		};
	}

	/**
	 * Valide en une commande le redimensionnement d'une jonction piloté par une branche
	 * extrême (voir `resolveExtremeBranchDrag`) : données, position et taille du nœud changent
	 * ensemble (un seul undo).
	 */
	applyJunctionBranchDrag(
		nodeId: string,
		result: {
			branches: JunctionData["branches"];
			pivotPosition: number;
			nodeX: number;
			width: number;
		},
	): void {
		const element = this.getJunctionOrThrow(nodeId);
		this.getStoreState().commandsStackManager.executeOperation([
			new ElementsUpdateCommand([
				this.junctionUpdate(element, {
					data: {
						branches: result.branches,
						branchesOrder: element.data.branchesOrder,
						pivotPosition: result.pivotPosition,
					},
					position: { x: result.nodeX, y: element.position.y },
					size: { width: result.width, height: element.size.height },
				}),
			]),
		]);
	}

	resizeNode(nodeId: string, size: Dimensions): void {
		const { grafcet, commandsStackManager } = this.getStoreState();
		const element = grafcet.getElementById(nodeId);
		if (
			!element ||
			(element.size.width === size.width && element.size.height === size.height)
		)
			return;
		commandsStackManager.executeOperation([
			new ElementsUpdateCommand([
				{
					type: element.type,
					id: nodeId,
					size: { ...size },
					previousSize: { ...element.size },
				},
			]),
		]);
	}

	resizePage({ size, offset }: PageResize): void {
		const { grafcet, commandsStackManager } = this.getStoreState();
		commandsStackManager.executeOperation([
			new PageResizeCommand({
				size,
				previousSize: { ...grafcet.getPageSize() },
				offset,
			}),
		]);
	}

	/**
	 * Insère une branche dans une jonction à la position `insertIndex` de
	 * `branchesOrder`. Données, position et taille du nœud changent en une seule
	 * commande (un seul undo). Sans effet s'il n'y a pas la place.
	 */
	addJunctionBranch(nodeId: string, insertIndex: number): void {
		const element = this.getJunctionOrThrow(nodeId);
		const result = computeBranchInsertion(
			element.data,
			element.size.width,
			element.position.x,
			this.getStoreState().grafcet.getPageSize().width,
			insertIndex,
			createRandomId(),
		);
		if (!result) return;
		this.getStoreState().commandsStackManager.executeOperation([
			new ElementsUpdateCommand([
				this.junctionUpdate(element, {
					data: {
						branches: result.branches,
						branchesOrder: result.branchesOrder,
						pivotPosition: result.pivotPosition,
					},
					position: { x: result.nodeX, y: element.position.y },
					size: { width: result.width, height: element.size.height },
				}),
			]),
		]);
	}

	deleteJunctionBranch(nodeId: string, branchId: string): void {
		const grafcet = this.getStoreState().grafcet;
		const element = this.getJunctionOrThrow(nodeId);
		if (!JunctionHelper.canRemoveBranch(element.data)) return;
		const connectionsToDelete = grafcet.getConnectionsByElementIdAndHandle(
			nodeId,
			branchId,
		);

		const trimmed = structuredClone(element.data) as JunctionData;
		delete trimmed.branches[branchId];
		trimmed.branchesOrder = trimmed.branchesOrder.filter(
			(id) => id !== branchId,
		);
		// Retirer une branche extrême recale le bord du nœud sur la nouvelle extrémité.
		const geometry = normalizeJunctionGeometry(
			trimmed,
			element.position.x,
			element.size.width,
		);

		this.getStoreState().commandsStackManager.executeOperation([
			new ElementsUpdateCommand([
				this.junctionUpdate(element, {
					data: geometry.data,
					position: { x: geometry.nodeX, y: element.position.y },
					size: { width: geometry.width, height: element.size.height },
				}),
			]),
			...ConnectionsCommandsFactory.onEdgesRemove(
				connectionsToDelete.map((c) => c.id),
				grafcet,
			).commands,
		]);
	}
}

/** The edges of the given connections take their data, the others keep their reference. */
function withConnectionsData(
	edges: GrafcetEdgeType[],
	connections: Connection[],
): GrafcetEdgeType[] {
	const dataById = new Map(connections.map((c) => [c.id, c.data]));
	return edges.map((edge) => {
		const data = dataById.get(edge.id);
		return data ? { ...edge, data } : edge;
	});
}
