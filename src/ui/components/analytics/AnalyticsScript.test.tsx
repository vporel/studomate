/**
 * @jest-environment jsdom
 */
import { flushPendingEvents } from "@/ui/services/analytics";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import AnalyticsScript from "./AnalyticsScript";

jest.mock("@/ui/services/analytics", () => ({
	UMAMI_SRC: "https://analytics.test/script.js",
	UMAMI_WEBSITE_ID: "website-id",
	flushPendingEvents: jest.fn(),
}));

let scriptProps: { src: string; onLoad: () => void } | undefined;
jest.mock("next/script", () => ({
	__esModule: true,
	default: (props: { src: string; onLoad: () => void }) => {
		scriptProps = props;
		return null;
	},
}));

describe("AnalyticsScript", () => {
	beforeEach(() => {
		scriptProps = undefined;
	});

	afterEach(() => {
		cleanup();
		Reflect.deleteProperty(navigator, "webdriver");
	});

	it("does not load the tracker without a visitor gesture", () => {
		render(<AnalyticsScript />);

		act(() => {
			fireEvent.scroll(window);
		});

		expect(scriptProps).toBeUndefined();
	});

	it.each([
		"pointerDown",
		"pointerMove",
		"touchStart",
		"wheel",
		"keyDown",
	] as const)("loads the tracker on %s", (gesture) => {
		render(<AnalyticsScript />);

		act(() => {
			fireEvent[gesture](document.body);
		});

		expect(scriptProps?.src).toBe("https://analytics.test/script.js");
	});

	it("never loads the tracker in an automated browser", () => {
		Object.defineProperty(navigator, "webdriver", {
			configurable: true,
			value: true,
		});
		render(<AnalyticsScript />);

		act(() => {
			fireEvent.pointerDown(document.body);
		});

		expect(scriptProps).toBeUndefined();
	});

	it("sends the pending events once the tracker is loaded", () => {
		render(<AnalyticsScript />);
		act(() => {
			fireEvent.keyDown(document.body);
		});

		scriptProps?.onLoad();

		expect(flushPendingEvents).toHaveBeenCalled();
	});
});
