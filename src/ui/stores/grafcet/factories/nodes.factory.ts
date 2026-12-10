import Element, {
	ElementType,
	JUNCTION_TYPES,
} from "@/schemas/grafcet/element.schema";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import type { GrafcetNodeType } from "@/ui/components/grafcet/flow/grafcet-nodes-definitions";
import AbstractNodesFactory from "@/ui/stores/shared/abstract-nodes.factory";

/** Types whose size can change, and is therefore read back from the domain. */
const RESIZABLE_TYPES: readonly ElementType[] = [
	...JUNCTION_TYPES,
	"action",
	"comment",
];

type GrafcetElementEntry = {
	id: string;
	element: Element<any>;
	type: ElementType;
};

class NodesFactory extends AbstractNodesFactory<
	GrafcetNodeType,
	Grafcet,
	GrafcetElementEntry
> {
	protected getDomainElements(grafcet: Grafcet): GrafcetElementEntry[] {
		const typesToElementsMap = grafcet.getTypeToElementsMap();
		const allElements: GrafcetElementEntry[] = [];
		(Object.keys(typesToElementsMap) as ElementType[]).forEach((type) => {
			typesToElementsMap[type].forEach((element) =>
				allElements.push({ id: element.id, element, type }),
			);
		});
		return allElements;
	}

	/**
	 * The size of a resizable node is carried by the domain, so that undo, redo and the
	 * properties panel show on the node. During a resize the view keeps priority.
	 */
	protected syncNode(
		prevNode: GrafcetNodeType,
		domain: GrafcetElementEntry,
	): GrafcetNodeType {
		const synced = super.syncNode(prevNode, domain);
		if (
			!RESIZABLE_TYPES.includes(domain.type) ||
			this.isNodeInGesture(prevNode) ||
			(synced.width === domain.element.size.width &&
				synced.height === domain.element.size.height)
		)
			return synced;
		return {
			...synced,
			width: domain.element.size.width,
			height: domain.element.size.height,
		};
	}

	protected buildNode(domain: GrafcetElementEntry): GrafcetNodeType {
		return {
			id: domain.element.id,
			type: domain.type,
			data: domain.element.data,
			position: domain.element.position,
			width: domain.element.size.width,
			height: domain.element.size.height,
			//The entry and exit steps of an expansion stay as long as it does
			...(domain.type === "step" && domain.element.data.macroRole
				? { deletable: false }
				: {}),
		} as GrafcetNodeType;
	}
}

const nodesFactory = new NodesFactory();
export default nodesFactory;
