import TabChannel, {
	createBroadcastTransport,
	type TabTransport,
} from "@/lib/tab-link/tab-channel";
import { type SceneMessage, sceneProtocol } from "./scene-messages";

export type SceneTransport = TabTransport;

export const SCENE_CHANNEL_PREFIX = "studomate:3d-scene:";

export function createBrowserSceneTransport(sessionId: string): SceneTransport {
	return createBroadcastTransport(`${SCENE_CHANNEL_PREFIX}${sessionId}`);
}

/** The channel shared by the editor tab and the scene tab of a session. */
export default class SceneChannel<
	Sent extends SceneMessage,
	Received extends SceneMessage,
> extends TabChannel<Sent, Received> {
	constructor(transport: SceneTransport) {
		super(transport, sceneProtocol as never);
	}
}
