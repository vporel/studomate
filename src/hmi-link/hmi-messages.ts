import createTabProtocol from "@/lib/tab-link/tab-protocol";

export const HMI_PROTOCOL_VERSION = 1;

export type HmiSimulationStatus = "stopped" | "running" | "paused";

export type HmiValue = boolean | number;

/** Editor tab → HMI tab. */
export type EditorToHmiMessage =
	/** The project as serialized JSON: the tab rebuilds its pages and variables from it. */
	| { type: "project"; project: string }
	| {
			type: "state";
			status: HmiSimulationStatus;
			/** The HMI page to show, `null` for the main one. */
			pageId: string | null;
			valuesByMnemonic: Record<string, HmiValue>;
			drivenInputIds: string[];
	  }
	| { type: "close" }
	| { type: "ping" };

/** HMI tab → editor tab. */
export type HmiToEditorMessage =
	| { type: "hello" }
	| { type: "pong" }
	| { type: "bye" }
	| { type: "dock-request" }
	| { type: "set-value"; mnemonic: string; value: HmiValue }
	| {
			type: "widget-event";
			pageId: string;
			widgetId: string;
			eventName: string;
	  };

export type HmiMessage = EditorToHmiMessage | HmiToEditorMessage;

export const EDITOR_TO_HMI_TYPES: readonly EditorToHmiMessage["type"][] = [
	"project",
	"state",
	"close",
	"ping",
];

export const hmiProtocol = createTabProtocol<HmiMessage>(HMI_PROTOCOL_VERSION, [
	...EDITOR_TO_HMI_TYPES,
	"hello",
	"pong",
	"bye",
	"dock-request",
	"set-value",
	"widget-event",
]);
