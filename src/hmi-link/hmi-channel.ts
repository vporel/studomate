import TabChannel, {
	createBroadcastTransport,
	type TabTransport,
} from "@/lib/tab-link/tab-channel";
import { type HmiMessage, hmiProtocol } from "./hmi-messages";

const HMI_CHANNEL_PREFIX = "studomate:hmi-simulation:";

export function createBrowserHmiTransport(sessionId: string): TabTransport {
	return createBroadcastTransport(`${HMI_CHANNEL_PREFIX}${sessionId}`);
}

/** The channel shared by the editor tab and the HMI tab of a session. */
export default class HmiChannel<
	Sent extends HmiMessage,
	Received extends HmiMessage,
> extends TabChannel<Sent, Received> {
	constructor(transport: TabTransport) {
		super(transport, hmiProtocol as never);
	}
}
