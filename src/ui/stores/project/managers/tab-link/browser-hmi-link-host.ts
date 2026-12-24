import routes from "@/app/routes";
import { createBrowserHmiTransport } from "@/hmi-link/hmi-channel";
import type { TabLinkHost } from "./abstract-tab-link.manager";
import claimPageSession from "./tab-session";

/** Host of the link with the HMI simulation tab in the real application. */
export default function createBrowserHmiLinkHost(): TabLinkHost {
	claimPageSession();
	return {
		createTransport: createBrowserHmiTransport,
		getSessionId: claimPageSession,
		openWindow: (sessionId) =>
			!!window.open(
				`${routes.hmiSimulation()}?session=${encodeURIComponent(sessionId)}`,
				`studomate-hmi-simulation-${sessionId}`,
			),
		now: () => Date.now(),
	};
}
