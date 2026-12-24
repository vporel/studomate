import type TabChannel from "@/lib/tab-link/tab-channel";
import type {
	EditorToTabCommonMessage,
	TabToEditorCommonMessage,
} from "@/ui/stores/project/managers/tab-link/abstract-tab-link.manager";

/** Phases every view tab goes through, besides those of its own content. */
export type TabViewPhase = "waiting" | "editor-closed" | "protocol-mismatch";

export const EDITOR_SILENCE_TIMEOUT_MS = 6000;
const WATCH_INTERVAL_MS = 1000;

/**
 * Browser tab side of the link with the editor: holds the connection and the phase to display.
 * A subclass calls `start` once its own fields are set.
 */
export default abstract class AbstractTabView<
	Sent extends { type: string },
	Received extends { type: string },
	Snapshot extends { phase: string },
> {
	private lastSeenAt: number;
	private readonly listeners = new Set<() => void>();
	private watchTimer: ReturnType<typeof setInterval> | null = null;

	constructor(
		private readonly channel: TabChannel<Sent, Received>,
		/** Another tab may share the channel: only the editor's messages tell about the editor. */
		private readonly editorTypes: readonly string[],
		private readonly clock: () => number,
		private readonly onClose: () => void,
		protected snapshot: Snapshot,
	) {
		this.lastSeenAt = clock();
	}

	/** Handles the messages specific to the view. */
	protected abstract handleViewMessage(message: Received): void;

	protected start(): void {
		this.channel.onMessage(
			(message) => this.handleMessage(message),
			(type) => this.handleForeignVersion(type),
		);
		this.watchTimer = setInterval(() => this.watchEditor(), WATCH_INTERVAL_MS);
		this.sendCommon({ type: "hello" });
	}

	getSnapshot = (): Snapshot => this.snapshot;

	subscribe = (listener: () => void): (() => void) => {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	};

	/** Asks the editor to show the view again; it closes this tab in answer. */
	requestDock(): void {
		this.sendCommon({ type: "dock-request" });
	}

	dispose(): void {
		if (this.watchTimer) clearInterval(this.watchTimer);
		this.sendCommon({ type: "bye" });
		this.channel.close();
		this.listeners.clear();
	}

	protected send(message: Sent): void {
		this.channel.send(message);
	}

	protected update(changes: Partial<Snapshot>): void {
		const keys = Object.keys(changes) as (keyof Snapshot)[];
		if (keys.every((key) => this.snapshot[key] === changes[key])) return;
		this.snapshot = { ...this.snapshot, ...changes };
		this.listeners.forEach((listener) => listener());
	}

	protected setPhase(phase: Snapshot["phase"]): void {
		this.update({ phase } as Partial<Snapshot>);
	}

	private sendCommon(message: TabToEditorCommonMessage): void {
		this.channel.send(message as unknown as Sent);
	}

	private handleForeignVersion(type: string): void {
		if (!this.editorTypes.includes(type)) return;
		this.lastSeenAt = this.clock();
		this.setPhase("protocol-mismatch");
	}

	private handleMessage(message: Received): void {
		if (!this.editorTypes.includes(message.type)) return;
		const { phase } = this.snapshot;
		const wasDisconnected =
			phase === "editor-closed" || phase === "protocol-mismatch";
		if (phase === "protocol-mismatch") this.setPhase("waiting");
		this.lastSeenAt = this.clock();
		switch ((message as unknown as EditorToTabCommonMessage).type) {
			case "ping":
				this.sendCommon({ type: "pong" });
				if (wasDisconnected) this.sendCommon({ type: "hello" });
				break;
			case "close":
				this.onClose();
				break;
			default:
				this.handleViewMessage(message);
		}
	}

	private watchEditor(): void {
		const silent = this.clock() - this.lastSeenAt > EDITOR_SILENCE_TIMEOUT_MS;
		const { phase } = this.snapshot;
		if (silent && phase !== "editor-closed" && phase !== "protocol-mismatch") {
			this.setPhase("editor-closed");
		}
	}
}
