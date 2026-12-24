import Connection from "@/schemas/grafcet/connection.schema";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import type { NodeChange } from "@xyflow/react";

/**
 * Connections with bends whose two ends are moved by the same offset, their bends translated by it.
 * The offset is measured from the saved positions, so it also covers a move in progress, including
 * one brought back to its origin.
 */
export default function getMovedConnections(
	changes: NodeChange<any>[],
	grafcet: Grafcet,
): Connection[] {
	const offsets = new Map<string, { x: number; y: number }>();
	for (const change of changes) {
		if (change.type !== "position" || !change.position) continue;
		const element = grafcet.getElementById(change.id);
		if (!element) continue;
		offsets.set(change.id, {
			x: change.position.x - element.position.x,
			y: change.position.y - element.position.y,
		});
	}
	return grafcet.connections.flatMap((connection) => {
		const source = offsets.get(connection.source.id);
		const target = offsets.get(connection.target.id);
		if (!source || !target || !connection.data?.points?.length) return [];
		if (source.x !== target.x || source.y !== target.y) return [];
		const moved = connection.copy();
		moved.data = {
			...moved.data,
			points: connection.data.points.map(([x, y]) => [
				x + source.x,
				y + source.y,
			]),
		};
		return [moved];
	});
}
