import HmiChannel from "@/hmi-link/hmi-channel";
import type {
	EditorToHmiMessage,
	HmiToEditorMessage,
} from "@/hmi-link/hmi-messages";
import Project from "@/schemas/project/project.schema";
import { createTransportPair } from "@tests/utils/transport-pair";
import { ProjectMode } from "../project-mode.enum";
import type { ProjectStoreState } from "../project.store.types";
import HmiSimulationLinkManager from "./hmi-simulation-link.manager";

function createHarness({
	mode = ProjectMode.SIMULATION,
	drivenInputIds = [] as string[],
} = {}) {
	const [editorEnd, tabEnd] = createTransportPair();
	const project = new Project("p1", "Projet", "");
	const page = project.createHmiPage("Vue 1");
	page.widgets = {
		button: {
			id: "button",
			data: {
				events: {
					onPress: [{ type: "navigate-to-page", targetHmiPageId: "other" }],
				},
			},
		},
	} as never;
	const variable = {
		id: "v1",
		isReadOnly: () => false,
		getDirection: () => "IN",
	};
	jest
		.spyOn(project, "findVariableByMnemonic")
		.mockImplementation((mnemonic) =>
			mnemonic === "start" ? (variable as never) : undefined,
		);
	let listener = () => {};
	const simulationManager = {
		setPhysicalInputValue: jest.fn(),
		setMemoryValue: jest.fn(),
	};
	const hmiManager = { executeAction: jest.fn() };
	let state = {
		project,
		mode,
		simulationPaused: false,
		hmiSimulationActivePageId: page.id,
		simulationVariablesStatesByMnemonic: { start: { value: false } },
		hardwareLink: { drivenInputIds },
		scene3dDrivenInputIds: [],
		simulationManager,
		hmiManager,
	} as unknown as ProjectStoreState;
	const manager = new HmiSimulationLinkManager(
		{
			createTransport: () => editorEnd,
			getSessionId: () => "session",
			openWindow: () => true,
			now: () => 0,
		},
		{
			getState: () => state,
			subscribe: (next) => {
				listener = next;
				return () => {};
			},
		},
	);
	const tab = new HmiChannel<HmiToEditorMessage, EditorToHmiMessage>(tabEnd);
	const received: EditorToHmiMessage[] = [];
	tab.onMessage((message) => received.push(message));
	manager.open();
	return {
		manager,
		tab,
		page,
		simulationManager,
		hmiManager,
		ofType: (type: EditorToHmiMessage["type"]) =>
			received.filter((message) => message.type === type),
		change: (changes: Partial<ProjectStoreState>) => {
			state = { ...state, ...changes };
			listener();
		},
	};
}

describe("HmiSimulationLinkManager", () => {
	afterEach(() => jest.clearAllTimers());
	beforeEach(() => jest.useFakeTimers());

	it("sends the project and the state to a tab that says hello", () => {
		const h = createHarness();

		h.tab.send({ type: "hello" });

		expect(h.ofType("project")).toHaveLength(1);
		expect(h.ofType("state")).toEqual([
			expect.objectContaining({
				status: "running",
				pageId: h.page.id,
				valuesByMnemonic: { start: false },
			}),
		]);
		h.manager.close();
	});

	it("sends only what changed", () => {
		const h = createHarness();
		h.tab.send({ type: "hello" });

		h.change({});
		h.change({ mode: ProjectMode.DESIGN });

		expect(h.ofType("project")).toHaveLength(1);
		expect(h.ofType("state")).toHaveLength(2);
		expect(h.ofType("state")[1]).toMatchObject({ status: "stopped" });
		h.manager.close();
	});

	it("writes the value set in the tab", () => {
		const h = createHarness();

		h.tab.send({ type: "set-value", mnemonic: "start", value: true });

		expect(h.simulationManager.setPhysicalInputValue).toHaveBeenCalledWith(
			"v1",
			true,
		);
		h.manager.close();
	});

	it.each([
		["out of simulation", { mode: ProjectMode.DESIGN }],
		["on a driven input", { drivenInputIds: ["v1"] }],
	])("ignores a value set %s", (_label, options) => {
		const h = createHarness(options);

		h.tab.send({ type: "set-value", mnemonic: "start", value: true });

		expect(h.simulationManager.setPhysicalInputValue).not.toHaveBeenCalled();
		h.manager.close();
	});

	it("runs the actions of a widget event", () => {
		const h = createHarness();

		h.tab.send({
			type: "widget-event",
			pageId: h.page.id,
			widgetId: "button",
			eventName: "onPress",
		});

		expect(h.hmiManager.executeAction).toHaveBeenCalledWith({
			type: "navigate-to-page",
			targetHmiPageId: "other",
		});
		h.manager.close();
	});

	it("tells the tab to close", () => {
		const h = createHarness();

		h.manager.close();

		expect(h.ofType("close")).toHaveLength(1);
	});
});
