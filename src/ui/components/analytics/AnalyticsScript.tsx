"use client";

import {
	flushPendingEvents,
	UMAMI_SRC,
	UMAMI_WEBSITE_ID,
} from "@/ui/services/analytics";
import Script from "next/script";
import { useEffect, useState } from "react";

// `scroll` is left out: a page can scroll with nobody present (scroll restoration, anchors).
const VISITOR_GESTURES = [
	"pointerdown",
	"pointermove",
	"touchstart",
	"wheel",
	"keydown",
] as const;

const LISTENER_OPTIONS = { capture: true, passive: true };

/** Loads the Umami tracker on the first visitor gesture, never in an automated browser. */
export default function AnalyticsScript() {
	const [visitorDetected, setVisitorDetected] = useState(false);

	useEffect(() => {
		if (navigator.webdriver) return;
		const stopListening = () =>
			VISITOR_GESTURES.forEach((gesture) =>
				window.removeEventListener(gesture, onGesture, LISTENER_OPTIONS),
			);
		const onGesture = () => {
			stopListening();
			setVisitorDetected(true);
		};
		VISITOR_GESTURES.forEach((gesture) =>
			window.addEventListener(gesture, onGesture, LISTENER_OPTIONS),
		);
		return stopListening;
	}, []);

	if (!visitorDetected) return null;
	return (
		<Script
			src={UMAMI_SRC}
			data-website-id={UMAMI_WEBSITE_ID}
			strategy="afterInteractive"
			onLoad={flushPendingEvents}
		/>
	);
}
