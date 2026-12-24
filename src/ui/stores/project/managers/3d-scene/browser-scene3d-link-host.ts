import { createBrowserSceneTransport } from "@/3d-scenes/link/scene-channel";
import routes from "@/app/routes";
import trackEvent from "@/ui/services/analytics";
import type { ProjectStoreGetFunction } from "@/ui/stores/project/project.store.types";
import claimPageSession from "../tab-link/tab-session";
import type { Scene3dLinkHost } from "./scene3d-link.manager";

/** Host of the link in the real application: the tab, its storage and the project store. */
export default function createBrowserScene3dLinkHost(
	getStoreState: ProjectStoreGetFunction,
): Scene3dLinkHost {
	claimPageSession();
	return {
		getScene: () => getStoreState().project?.scene3d ?? null,
		getProjectName: () => getStoreState().project?.name ?? "",
		getSnapshot: () => getStoreState().simulationManager.getScene3dSnapshot(),
		subscribeState: (listener) =>
			getStoreState().simulationManager.subscribeScene3d(listener),
		sendInteraction: (interaction) =>
			getStoreState().simulationManager.sendScene3dInteraction(interaction),
		createTransport: createBrowserSceneTransport,
		connectScene: createBrowserSceneTransport,
		getSessionId: claimPageSession,
		openWindow: (sessionId) => {
			const opened = window.open(
				`${routes.scene()}?session=${encodeURIComponent(sessionId)}`,
				`studomate-3d-scene-${sessionId}`,
			);
			if (!opened) return false;
			trackEvent("scene-opened", {
				scene: getStoreState().project?.scene3d?.sceneId,
				mode: "window",
			});
			return true;
		},
		now: () => Date.now(),
	};
}
