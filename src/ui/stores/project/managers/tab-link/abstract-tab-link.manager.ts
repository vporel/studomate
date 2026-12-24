import type TabChannel from "@/lib/tab-link/tab-channel";
import type { TabTransport } from "@/lib/tab-link/tab-channel";

export const PING_INTERVAL_MS = 2000;
const CONNECTION_TIMEOUT_MS = 3 * PING_INTERVAL_MS;
/** A new tab first loads its page, so its first answer may take a while. */
export const TAB_FIRST_ANSWER_TIMEOUT_MS = 15_000;

/** What the editor needs to reach the tab of a view. */
export interface TabLinkHost {
	createTransport(sessionId: string): TabTransport;
	/** Stable id of this editor tab, kept across a page reload. */
	getSessionId(): string;
	/** False when the browser refused to open the tab (blocked pop-up). */
	openWindow(sessionId: string): boolean;
	now(): number;
}

export type TabLinkListeners = {
	/** The tab asks to be shown in the editor again. */
	onDockRequested?: () => void;
	/**
	 * The tab started or stopped answering, or never answered after it was opened, while the view
	 * is not shown in the page.
	 */
	onTabConnectionChange?: (connected: boolean) => void;
};

/** Messages every view sends to its editor. */
export type TabToEditorCommonMessage =
	| { type: "hello" }
	| { type: "pong" }
	| { type: "bye" }
	| { type: "dock-request" };

/** Messages every editor sends to its view. */
export type EditorToTabCommonMessage = { type: "close" } | { type: "ping" };

/** Editor side of the link with the browser tab of a view. */
export default abstract class AbstractTabLinkManager<
	Sent extends { type: string },
	Received extends { type: string },
> {
	protected channel: TabChannel<Sent, Received> | null = null;
	/** The view linked lives in this very page: there is no tab to watch. */
	protected inline = false;
	private unsubscribe: (() => void) | null = null;
	private pingTimer: ReturnType<typeof setInterval> | null = null;
	private lastPongAt: number | null = null;
	private reportedConnected = false;
	private tabAwaitedSince: number | null = null;

	constructor(
		private readonly tabHost: TabLinkHost,
		private readonly listeners: TabLinkListeners = {},
	) {}

	protected abstract createChannel(
		transport: TabTransport,
	): TabChannel<Sent, Received>;

	/** Starts pushing the changes of the editor to the view; returns how to stop. */
	protected abstract subscribe(): () => void;

	/** Sends everything a view that just arrived needs. */
	protected abstract sendAll(): void;

	/** Handles the messages specific to the view. */
	protected abstract handleViewMessage(message: Received): void;

	/** Forgets what was already sent. */
	protected abstract resetSent(): void;

	/**
	 * Opens (or focuses) the tab of this editor tab and connects to it. False when the browser
	 * blocked the tab: opening it again from a click on the page then succeeds.
	 */
	open(): boolean {
		const sessionId = this.tabHost.getSessionId();
		this.connect(sessionId);
		const opened = this.tabHost.openWindow(sessionId);
		if (opened) {
			this.inline = false;
			if (!this.isViewConnected()) this.tabAwaitedSince = this.tabHost.now();
		}
		this.send({ type: "ping" });
		return opened;
	}

	/** True while the tab answers the pings. */
	isViewConnected(): boolean {
		return (
			this.lastPongAt !== null &&
			this.tabHost.now() - this.lastPongAt <= CONNECTION_TIMEOUT_MS
		);
	}

	/** Tells the tab to close itself, then forgets it. */
	close(): void {
		if (!this.channel) return;
		this.send({ type: "close" });
		this.disconnect();
	}

	protected connect(sessionId: string): void {
		if (this.channel) return;
		const channel = this.createChannel(
			this.tabHost.createTransport(sessionId),
		);
		this.channel = channel;
		channel.onMessage((message) => this.handleMessage(message));
		this.unsubscribe = this.subscribe();
		this.pingTimer = setInterval(() => {
			this.send({ type: "ping" });
			this.reportConnection();
		}, PING_INTERVAL_MS);
	}

	protected disconnect(): void {
		this.unsubscribe?.();
		this.unsubscribe = null;
		if (this.pingTimer) clearInterval(this.pingTimer);
		this.pingTimer = null;
		this.channel?.close();
		this.channel = null;
		this.resetSent();
		this.lastPongAt = null;
		this.inline = false;
		this.reportedConnected = false;
		this.tabAwaitedSince = null;
	}

	private send(message: EditorToTabCommonMessage): void {
		this.channel?.send(message as unknown as Sent);
	}

	private reportConnection(): void {
		if (this.inline) return;
		const connected = this.isViewConnected();
		if (connected) this.tabAwaitedSince = null;
		else if (
			this.tabAwaitedSince !== null &&
			this.tabHost.now() - this.tabAwaitedSince > TAB_FIRST_ANSWER_TIMEOUT_MS
		) {
			this.tabAwaitedSince = null;
			this.listeners.onTabConnectionChange?.(false);
			return;
		}
		if (connected === this.reportedConnected) return;
		this.reportedConnected = connected;
		this.listeners.onTabConnectionChange?.(connected);
	}

	private handleMessage(message: Received): void {
		switch (message.type) {
			case "hello":
				this.lastPongAt = this.tabHost.now();
				this.sendAll();
				this.reportConnection();
				break;
			case "pong":
				this.lastPongAt = this.tabHost.now();
				this.reportConnection();
				break;
			case "bye":
				this.lastPongAt = null;
				this.reportConnection();
				break;
			case "dock-request":
				this.listeners.onDockRequested?.();
				break;
			default:
				this.handleViewMessage(message);
		}
	}
}
