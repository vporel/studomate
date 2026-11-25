/**
 * @jest-environment jsdom
 */
import trackEvent, { flushPendingEvents } from "./analytics";

describe("trackEvent", () => {
	afterEach(() => {
		delete window.umami;
	});

	it("transmet l'événement à Umami quand il est présent", () => {
		const track = jest.fn();
		window.umami = { track };

		trackEvent("simulation-started", { mode: "continuous" });

		expect(track).toHaveBeenCalledWith("simulation-started", {
			mode: "continuous",
		});
	});

	it("ne jette pas quand Umami est absent", () => {
		expect(() => trackEvent("project-created")).not.toThrow();
	});

	it("sends the events recorded before Umami was available, only once", () => {
		const track = jest.fn();
		window.umami = { track };
		flushPendingEvents();
		track.mockClear();
		delete window.umami;
		trackEvent("project-created", { source: "template" });
		window.umami = { track };

		flushPendingEvents();
		flushPendingEvents();

		expect(track.mock.calls).toEqual([
			["project-created", { source: "template" }],
		]);
	});

	it("keeps a bounded number of pending events", () => {
		const track = jest.fn();
		window.umami = { track };
		flushPendingEvents();
		track.mockClear();
		delete window.umami;
		for (let i = 0; i < 25; i++) trackEvent(`event-${i}`);
		window.umami = { track };

		flushPendingEvents();

		expect(track).toHaveBeenCalledTimes(20);
	});

	it("keeps the pending events while Umami is still absent", () => {
		trackEvent("simulation-started");
		flushPendingEvents();
		const track = jest.fn();
		window.umami = { track };

		flushPendingEvents();

		expect(track).toHaveBeenCalledWith("simulation-started", undefined);
	});
});
