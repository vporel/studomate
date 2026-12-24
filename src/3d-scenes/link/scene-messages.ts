import createTabProtocol from "@/lib/tab-link/tab-protocol";

export const SCENE_PROTOCOL_VERSION = 1;

export type SceneSimulationStatus = "stopped" | "running" | "paused";

/** Editor tab → scene tab. */
export type EditorToSceneMessage =
	| {
			type: "config";
			sceneId: string;
			sceneVersion: number;
			projectName: string;
	  }
	| {
			type: "state";
			sceneId: string;
			sceneVersion: number;
			state: unknown;
			simTimeMs: number;
			status: SceneSimulationStatus;
	  }
	| { type: "close" }
	| { type: "ping" };

/** Scene tab → editor tab. */
export type SceneToEditorMessage =
	| { type: "hello" }
	| { type: "interaction"; interaction: unknown }
	| { type: "pong" }
	| { type: "bye" }
	| { type: "dock-request" };

export type SceneMessage = EditorToSceneMessage | SceneToEditorMessage;

export type SceneEnvelope<M extends SceneMessage = SceneMessage> = M & {
	protocolVersion: number;
};

export const EDITOR_TO_SCENE_TYPES: readonly EditorToSceneMessage["type"][] = [
	"config",
	"state",
	"close",
	"ping",
];

const MESSAGE_TYPES: readonly SceneMessage["type"][] = [
	...EDITOR_TO_SCENE_TYPES,
	"hello",
	"interaction",
	"pong",
	"bye",
	"dock-request",
];

export const sceneProtocol = createTabProtocol<SceneMessage>(
	SCENE_PROTOCOL_VERSION,
	MESSAGE_TYPES,
);

export function toEnvelope<M extends SceneMessage>(
	message: M,
): SceneEnvelope<M> {
	return sceneProtocol.toEnvelope(message);
}

/** The message carried by `raw`, or `null` when it is not a message of this protocol version. */
export function parseSceneMessage(raw: unknown): SceneMessage | null {
	return sceneProtocol.parse(raw);
}

/**
 * The type of `raw` when it is a message of this protocol sent by a tab running another protocol
 * version, `null` otherwise.
 */
export function foreignVersionMessageType(
	raw: unknown,
): SceneMessage["type"] | null {
	return sceneProtocol.foreignVersionType(raw);
}
