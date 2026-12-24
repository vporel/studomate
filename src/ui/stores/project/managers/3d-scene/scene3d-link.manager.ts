import SceneChannel, {
	type SceneTransport,
} from "@/3d-scenes/link/scene-channel";
import type {
	EditorToSceneMessage,
	SceneToEditorMessage,
} from "@/3d-scenes/link/scene-messages";
import type { Scene3d } from "@/schemas/3d-scene/scene3d.schema";
import AbstractTabLinkManager, {
	type TabLinkHost,
	type TabLinkListeners,
} from "../tab-link/abstract-tab-link.manager";
import type { Scene3dStateSnapshot } from "./scene3d-simulation.bridge";

export interface Scene3dLinkHost extends TabLinkHost {
	getScene(): Scene3d | null;
	getProjectName(): string;
	getSnapshot(): Scene3dStateSnapshot | null;
	subscribeState(
		listener: (snapshot: Scene3dStateSnapshot) => void,
	): () => void;
	sendInteraction(interaction: unknown): void;
	/**
	 * Hosts whose scene lives in the same page: the end of the link the scene reads, once the
	 * editor end of that session exists.
	 */
	connectScene?(sessionId: string): SceneTransport;
}

/**
 * Editor side of the link with the 3D scene of a session: sends it the configuration and the
 * state of the model, and hands its interactions to the simulation.
 */
export default class Scene3dLinkManager extends AbstractTabLinkManager<
	EditorToSceneMessage,
	SceneToEditorMessage
> {
	private lastSentKey: string | null = null;

	constructor(
		private readonly host: Scene3dLinkHost,
		listeners: TabLinkListeners = {},
	) {
		super(host, listeners);
	}

	/**
	 * Connects the editor to a scene shown in this very page, and returns the end of the link the
	 * scene has to read.
	 */
	openInline(): SceneTransport {
		const { connectScene } = this.host;
		if (!connectScene) {
			throw new Error("This host cannot show the scene in the page");
		}
		const sessionId = this.host.getSessionId();
		this.connect(sessionId);
		this.inline = true;
		return connectScene.call(this.host, sessionId);
	}

	/**
	 * Ends the link of a scene shown in the page. A scene tab opened since then keeps the link:
	 * the page's view is torn down after the tab was requested.
	 */
	releaseInline(): void {
		if (!this.inline) return;
		this.disconnect();
	}

	/** To call when the scene or the name of the project changed. */
	onSceneChanged(): void {
		if (!this.channel) return;
		if (!this.host.getScene()) {
			this.close();
			return;
		}
		this.sendAll();
	}

	protected createChannel(transport: SceneTransport) {
		return new SceneChannel<EditorToSceneMessage, SceneToEditorMessage>(
			transport,
		);
	}

	protected subscribe(): () => void {
		return this.host.subscribeState((snapshot) => this.sendState(snapshot));
	}

	protected handleViewMessage(message: SceneToEditorMessage): void {
		if (message.type === "interaction") {
			this.host.sendInteraction(message.interaction);
		}
	}

	protected resetSent(): void {
		this.lastSentKey = null;
	}

	protected sendAll(): void {
		const scene = this.host.getScene();
		if (!scene || !this.channel) return;
		this.channel.send({
			type: "config",
			sceneId: scene.sceneId,
			sceneVersion: scene.sceneVersion,
			projectName: this.host.getProjectName(),
		});
		this.lastSentKey = null;
		const snapshot = this.host.getSnapshot();
		if (snapshot) this.sendState(snapshot);
	}

	private sendState(snapshot: Scene3dStateSnapshot): void {
		if (!this.channel) return;
		const key = JSON.stringify([
			snapshot.sceneId,
			snapshot.sceneVersion,
			snapshot.status,
			snapshot.state,
		]);
		if (key === this.lastSentKey) return;
		this.lastSentKey = key;
		this.channel.send({ type: "state", ...snapshot });
	}
}
