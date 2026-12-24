/**
 * @jest-environment jsdom
 */
import HmiChannel from "@/hmi-link/hmi-channel";
import type {
	EditorToHmiMessage,
	HmiToEditorMessage,
} from "@/hmi-link/hmi-messages";
import Project from "@/schemas/project/project.schema";
import { act, fireEvent, screen } from "@testing-library/react";
import { renderWithI18n } from "@tests/utils/i18n";
import { createTransportPair } from "@tests/utils/transport-pair";
import { HmiTabContent } from "./HmiTabApp";
import HmiTabView from "./hmi-tab-view";

function setup() {
	const [editorEnd, tabEnd] = createTransportPair();
	const editor = new HmiChannel<EditorToHmiMessage, HmiToEditorMessage>(
		editorEnd,
	);
	const received: HmiToEditorMessage[] = [];
	editor.onMessage((message) => received.push(message));
	const view = new HmiTabView({
		transport: tabEnd,
		now: () => 0,
		onClose: jest.fn(),
	});
	const rendered = renderWithI18n(<HmiTabContent view={view} />);
	const project = new Project("p1", "Mon projet", "");
	project.createHmiPage("Vue 1");
	const send = (message: EditorToHmiMessage) =>
		act(() => editor.send(message));
	const sendState = (status: "running" | "stopped") =>
		send({
			type: "state",
			status,
			pageId: null,
			valuesByMnemonic: {},
			drivenInputIds: [],
		});
	return { view, received, rendered, project, send, sendState };
}

describe("HMI simulation tab", () => {
	beforeEach(() => jest.useFakeTimers());
	afterEach(() => jest.useRealTimers());

	it("says hello and waits for the editor", () => {
		const h = setup();

		expect(h.received).toEqual([{ type: "hello" }]);
		expect(screen.getByRole("status")).toHaveTextContent(
			"En attente de l'éditeur…",
		);
		h.view.dispose();
	});

	it("shows the project received, and offers to go back while it runs", () => {
		const h = setup();

		h.send({ type: "project", project: JSON.stringify(h.project) });
		h.sendState("running");

		expect(screen.getByText("Mon projet")).toBeInTheDocument();
		expect(document.title).toBe("Simulation HMI : Mon projet");
		fireEvent.click(
			screen.getByRole("button", { name: "Revenir dans l'éditeur" }),
		);
		expect(h.received).toContainEqual({ type: "dock-request" });
		h.view.dispose();
	});

	it("sends what the user does only while the simulation runs", () => {
		const h = setup();

		h.sendState("stopped");
		h.view.setValue("start", true);
		h.sendState("running");
		h.view.setValue("start", true);

		expect(
			h.received.filter((message) => message.type === "set-value"),
		).toHaveLength(1);
		h.view.dispose();
	});
});
