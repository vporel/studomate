import HmiChannel from "@/hmi-link/hmi-channel";
import {
	EDITOR_TO_HMI_TYPES,
	type EditorToHmiMessage,
	type HmiSimulationStatus,
	type HmiToEditorMessage,
	type HmiValue,
} from "@/hmi-link/hmi-messages";
import type { TabTransport } from "@/lib/tab-link/tab-channel";
import Project from "@/schemas/project/project.schema";
import AbstractTabView, {
	type TabViewPhase,
} from "@/ui/components/tab-view/abstract-tab-view";
import type { HmiRuntimeState } from "@/ui/components/hmi/view/hmi-runtime";
import { createStore, type StoreApi } from "zustand";

export type HmiTabPhase = TabViewPhase | HmiSimulationStatus;

export type HmiTabSnapshot = {
	phase: HmiTabPhase;
	/** The page the editor navigated to, `null` for the main one. */
	pageId: string | null;
};

export interface HmiTabViewDeps {
	transport: TabTransport;
	now(): number;
	onClose(): void;
}

/** HMI tab side of the link: holds the project and the values the widgets read. */
export default class HmiTabView extends AbstractTabView<
	HmiToEditorMessage,
	EditorToHmiMessage,
	HmiTabSnapshot
> {
	readonly runtime: StoreApi<HmiRuntimeState> = createStore<HmiRuntimeState>(
		() => ({
			project: null,
			simulationVariablesStatesByMnemonic: {},
			hardwareLink: { drivenInputIds: [] } as never,
			scene3dDrivenInputIds: [],
		}),
	);

	constructor(deps: HmiTabViewDeps) {
		super(
			new HmiChannel(deps.transport),
			EDITOR_TO_HMI_TYPES,
			() => deps.now(),
			() => deps.onClose(),
			{ phase: "waiting", pageId: null },
		);
		this.start();
	}

	/** Ignored unless the simulation is running or paused. */
	setValue(mnemonic: string, value: HmiValue): void {
		if (this.isInteractive())
			this.send({ type: "set-value", mnemonic, value });
	}

	/** Ignored unless the simulation is running or paused. */
	triggerEvent(pageId: string, widgetId: string, eventName: string): void {
		if (this.isInteractive())
			this.send({ type: "widget-event", pageId, widgetId, eventName });
	}

	protected handleViewMessage(message: EditorToHmiMessage): void {
		if (message.type === "project") {
			this.runtime.setState({
				project: Project.createFromJSON(message.project),
			});
		} else if (message.type === "state") {
			this.runtime.setState({
				simulationVariablesStatesByMnemonic: Object.fromEntries(
					Object.entries(message.valuesByMnemonic).map(([mnemonic, value]) => [
						mnemonic,
						{ value },
					]),
				) as HmiRuntimeState["simulationVariablesStatesByMnemonic"],
				scene3dDrivenInputIds: message.drivenInputIds,
			});
			this.update({ phase: message.status, pageId: message.pageId });
		}
	}

	private isInteractive(): boolean {
		const { phase } = this.snapshot;
		return phase === "running" || phase === "paused";
	}
}
