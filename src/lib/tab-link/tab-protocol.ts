import { isRecord } from "@/lib/object";

export type TabMessage = { type: string };

/** The versioned envelope of the messages exchanged by two browser tabs. */
export default function createTabProtocol<M extends TabMessage>(
	version: number,
	types: readonly M["type"][],
) {
	const isKnown = (type: unknown): type is M["type"] =>
		types.includes(type as M["type"]);
	return {
		toEnvelope<N extends M>(message: N): N & { protocolVersion: number } {
			return { ...message, protocolVersion: version };
		},
		/** The message carried by `raw`, `null` when it is not a message of this protocol version. */
		parse(raw: unknown): M | null {
			if (!isRecord(raw)) return null;
			const { protocolVersion, ...message } = raw as Record<string, unknown>;
			if (protocolVersion !== version || !isKnown(message.type)) return null;
			return message as unknown as M;
		},
		/** The type of `raw` when a tab running another version of the protocol sent it. */
		foreignVersionType(raw: unknown): M["type"] | null {
			if (!isRecord(raw)) return null;
			const { protocolVersion, type } = raw as Record<string, unknown>;
			return typeof protocolVersion === "number" &&
				protocolVersion !== version &&
				isKnown(type)
				? type
				: null;
		},
	};
}

export type TabProtocol<M extends TabMessage> = ReturnType<
	typeof createTabProtocol<M>
>;
