import {
	deleteDraft,
	getDraft,
	parseDraftProject,
	saveDraft,
} from "@/persistence/draft.storage";
import {
	getPagesSession,
	setPagesSession,
} from "@/persistence/pages-session.storage";
import {
	getAutoOpenHmiSimulationOnStart,
	getSimulationViewAutoOpenHintSeen,
	getStoredHmiSimulationDisplayMode,
	getStoredScene3dDisplayMode,
	getStoredSimulationMode,
	resolveUiLocale,
	setSimulationViewAutoOpenHintSeen,
	setStoredHmiSimulationDisplayMode,
	setStoredScene3dDisplayMode,
	setStoredSimulationMode,
} from "@/persistence/preferences.storage";
import HybridProjectRepository from "@/persistence/repositories/hybrid.project.repository";
import { getT } from "@/ui/i18n/translateGlobal";
import trackEvent from "@/ui/services/analytics";
import notifyFeedbackMilestone from "@/ui/services/feedback-prompt";
import { authStore, isAnonymousUser } from "@/ui/stores/auth/auth.store";
import { ViewDisplayMode } from "@/ui/stores/project/view-display-mode.enum";
import { toast } from "react-toastify";
import createBrowserHmiLinkHost from "../managers/tab-link/browser-hmi-link-host";
import createBrowserScene3dLinkHost from "../managers/3d-scene/browser-scene3d-link-host";
import createBrowserRemoteIoDevice from "../managers/hardware-link/browser-remote-io-device";
import ToastHardwareLinkNotifier from "../managers/hardware-link/toast.hardware-link.notifier";
import lazyBrowserHeartbeat from "../managers/simulation/lazy-browser-heartbeat";
import ToastSimulationNotifier from "../managers/simulation/toast.simulation.notifier";
import { SimulationMode } from "../simulation-mode.enum";
import { getActivePageIdFromUrl, setActivePageIdInUrl } from "../url/pages-url";
import {
	clearShareTokenFromUrl,
	getHandoffIdFromUrl,
	getProjectIdFromUrl,
	getShareTokenFromUrl,
	getTemplateIdFromUrl,
	setProjectIdInUrl,
	setShareTokenInUrl,
} from "../url/project-url";
import type { ProjectStoreEnvironment } from "./project-store-environment";

/** Environment of the `/app` page: browser storage, URL, cloud, toasts, analytics. */
export default function createAppProjectStoreEnvironment(
	overrides: Partial<ProjectStoreEnvironment> = {},
): ProjectStoreEnvironment {
	return {
		getLocale: resolveUiLocale,
		translate: getT,
		notifications: { error: (message) => toast.error(message) },
		capabilities: {
			export: true,
			crossReference: true,
			programExecutionExclusionToggle: true,
		},
		analytics: { trackEvent },
		feedback: { notify: notifyFeedbackMilestone },
		simulationNotifier: new ToastSimulationNotifier(),
		hardwareNotifier: new ToastHardwareLinkNotifier(),
		heartbeat: lazyBrowserHeartbeat,
		createScene3dHost: createBrowserScene3dLinkHost,
		createHmiSimulationLinkHost: createBrowserHmiLinkHost,
		scene3dDisplay: {
			availableModes: [
				ViewDisplayMode.SIDE_PANEL,
				ViewDisplayMode.FLOATING_BOX,
				ViewDisplayMode.PAGE,
				ViewDisplayMode.BROWSER_TAB,
			],
			defaultMode: ViewDisplayMode.SIDE_PANEL,
		},
		hmiSimulationDisplay: {
			availableModes: [
				ViewDisplayMode.PAGE,
				ViewDisplayMode.FLOATING_BOX,
				ViewDisplayMode.BROWSER_TAB,
			],
			defaultMode: ViewDisplayMode.FLOATING_BOX,
		},
		preferences: {
			getSimulationMode: () =>
				getStoredSimulationMode(Object.values(SimulationMode)) ??
				SimulationMode.CONTINUOUS,
			setSimulationMode: setStoredSimulationMode,
			getAutoOpenHmiSimulationOnStart,
			getSimulationViewAutoOpenHintSeen,
			setSimulationViewAutoOpenHintSeen,
			getScene3dDisplayMode: () =>
				getStoredScene3dDisplayMode(Object.values(ViewDisplayMode)),
			setScene3dDisplayMode: setStoredScene3dDisplayMode,
			getHmiSimulationDisplayMode: () =>
				getStoredHmiSimulationDisplayMode(Object.values(ViewDisplayMode)),
			setHmiSimulationDisplayMode: setStoredHmiSimulationDisplayMode,
		},
		hardware: { createDevice: createBrowserRemoteIoDevice },
		persistence: {
			repository: new HybridProjectRepository(),
			initialBootStatus: () =>
				getProjectIdFromUrl() ||
				getShareTokenFromUrl() ||
				getTemplateIdFromUrl() ||
				getHandoffIdFromUrl()
					? "restoring"
					: "idle",
			url: {
				getActivePageId: getActivePageIdFromUrl,
				setActivePageId: setActivePageIdInUrl,
				setProjectId: setProjectIdInUrl,
				setShareToken: setShareTokenInUrl,
				clearShareToken: clearShareTokenFromUrl,
			},
			pagesSession: { get: getPagesSession, set: setPagesSession },
			drafts: {
				get: getDraft,
				save: saveDraft,
				delete: deleteDraft,
				parse: parseDraftProject,
			},
			auth: { store: authStore, isAnonymousUser },
		},
		...overrides,
	};
}
