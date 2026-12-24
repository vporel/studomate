import HmiChannel from "@/hmi-link/hmi-channel";
import type {
	EditorToHmiMessage,
	HmiToEditorMessage,
} from "@/hmi-link/hmi-messages";
import type { TabTransport } from "@/lib/tab-link/tab-channel";
import { isInputDriven } from "../driven-inputs.selector";
import {
	setHmiVariableValue,
	triggerHmiWidgetEvent,
} from "../hmi-simulation-interactions";
import { ProjectMode } from "../project-mode.enum";
import type { ProjectStoreState } from "../project.store.types";
import AbstractTabLinkManager, {
	type TabLinkHost,
	type TabLinkListeners,
} from "./tab-link/abstract-tab-link.manager";

export type HmiSimulationLinkStore = {
	getState(): ProjectStoreState;
	subscribe(listener: () => void): () => void;
};

/**
 * Editor side of the link with the HMI simulation tab: sends it the project and the values of the
 * variables, and applies what the user does there.
 */
export default class HmiSimulationLinkManager extends AbstractTabLinkManager<
	EditorToHmiMessage,
	HmiToEditorMessage
> {
	private sentProject: ProjectStoreState["project"] = null;
	private sentState: string | null = null;

	constructor(
		host: TabLinkHost,
		private readonly store: HmiSimulationLinkStore,
		listeners: TabLinkListeners = {},
	) {
		super(host, listeners);
	}

	protected createChannel(transport: TabTransport) {
		return new HmiChannel<EditorToHmiMessage, HmiToEditorMessage>(transport);
	}

	protected subscribe(): () => void {
		return this.store.subscribe(() => this.sendChanges());
	}

	protected sendAll(): void {
		this.resetSent();
		this.sendChanges();
	}

	protected resetSent(): void {
		this.sentProject = null;
		this.sentState = null;
	}

	protected handleViewMessage(message: HmiToEditorMessage): void {
		const state = this.store.getState();
		if (state.mode !== ProjectMode.SIMULATION) return;
		if (message.type === "set-value") {
			const variable = state.project?.findVariableByMnemonic(message.mnemonic);
			if (variable && !isInputDriven(state, variable.id)) {
				setHmiVariableValue(state, message.mnemonic, message.value);
			}
		} else if (message.type === "widget-event") {
			triggerHmiWidgetEvent(
				state.hmiManager,
				state.project?.getHmiPage(message.pageId)?.widgets[message.widgetId],
				message.eventName,
			);
		}
	}

	private sendChanges(): void {
		const state = this.store.getState();
		const { project } = state;
		if (!this.channel || !project) return;
		if (project !== this.sentProject) {
			this.sentProject = project;
			this.channel.send({ type: "project", project: JSON.stringify(project) });
		}
		const message: EditorToHmiMessage = {
			type: "state",
			status:
				state.mode !== ProjectMode.SIMULATION
					? "stopped"
					: state.simulationPaused
						? "paused"
						: "running",
			pageId: state.hmiSimulationActivePageId,
			valuesByMnemonic: Object.fromEntries(
				Object.entries(state.simulationVariablesStatesByMnemonic).map(
					([mnemonic, variable]) => [mnemonic, variable.value],
				),
			),
			drivenInputIds: [
				...state.hardwareLink.drivenInputIds,
				...state.scene3dDrivenInputIds,
			],
		};
		const key = JSON.stringify(message);
		if (key === this.sentState) return;
		this.sentState = key;
		this.channel.send(message);
	}
}
