import type { TabMessage, TabProtocol } from "./tab-protocol";

/** Minimal shape of a `BroadcastChannel`, so that tests run without a browser. */
export interface TabTransport {
	postMessage(data: unknown): void;
	onmessage: ((event: { data: unknown }) => void) | null;
	close(): void;
}

export function createBroadcastTransport(name: string): TabTransport {
	const channel = new BroadcastChannel(name);
	const transport: TabTransport = {
		postMessage: (data) => channel.postMessage(data),
		onmessage: null,
		close: () => channel.close(),
	};
	channel.onmessage = (event) => transport.onmessage?.({ data: event.data });
	return transport;
}

/** Typed, versioned messages over a transport shared by two tabs. */
export default class TabChannel<
	Sent extends TabMessage,
	Received extends TabMessage,
> {
	constructor(
		private readonly transport: TabTransport,
		private readonly protocol: TabProtocol<Sent | Received>,
	) {}

	send(message: Sent): void {
		this.transport.postMessage(this.protocol.toEnvelope(message));
	}

	/**
	 * Messages of another protocol version, or not of the protocol, are dropped;
	 * `onForeignVersion` is told the type of those sent by a tab on another protocol version.
	 */
	onMessage(
		handler: (message: Received) => void,
		onForeignVersion?: (type: (Sent | Received)["type"]) => void,
	): void {
		this.transport.onmessage = (event) => {
			const message = this.protocol.parse(event.data);
			if (message) {
				handler(message as Received);
				return;
			}
			const foreignType = this.protocol.foreignVersionType(event.data);
			if (foreignType) onForeignVersion?.(foreignType);
		};
	}

	close(): void {
		this.transport.onmessage = null;
		this.transport.close();
	}
}
