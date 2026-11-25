/**
 * Mesure d'audience via Umami. Le script n'est chargé que si
 * `NEXT_PUBLIC_UMAMI_SRC` et `NEXT_PUBLIC_UMAMI_WEBSITE_ID` sont définis et que
 * l'application tourne en `prod` (voir `AnalyticsScript`) ; tant qu'il n'est pas
 * chargé, `trackEvent` met les événements en attente.
 */

import { isProdEnv } from "@/app-env";

type UmamiTracker = {
	track: (eventName: string, eventData?: Record<string, unknown>) => void;
};

declare global {
	interface Window {
		umami?: UmamiTracker;
	}
}

export const UMAMI_SRC = process.env.NEXT_PUBLIC_UMAMI_SRC;
export const UMAMI_WEBSITE_ID = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID;

export const analyticsEnabled =
	isProdEnv && Boolean(UMAMI_SRC && UMAMI_WEBSITE_ID);

// The tracker loads late, or never: only the first events are kept.
const MAX_PENDING_EVENTS = 20;
const pendingEvents: Parameters<UmamiTracker["track"]>[] = [];

export default function trackEvent(
	eventName: string,
	eventData?: Record<string, unknown>,
): void {
	if (typeof window === "undefined") return;
	if (window.umami) window.umami.track(eventName, eventData);
	else if (pendingEvents.length < MAX_PENDING_EVENTS)
		pendingEvents.push([eventName, eventData]);
}

/** Sends the events recorded before the tracker was available. */
export function flushPendingEvents(): void {
	const tracker = window.umami;
	if (!tracker) return;
	pendingEvents.splice(0).forEach((event) => tracker.track(...event));
}
