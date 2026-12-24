import type { HmiAction, HmiWidget } from "@/schemas/hmi/hmi-widget.schema";
import type { ProjectStoreState } from "./project.store.types";

/**
 * Writes a value in the variable a widget is bound to: a physical input or a memory. An output is
 * never targeted.
 */
export function setHmiVariableValue(
	{
		project,
		simulationManager,
	}: Pick<ProjectStoreState, "project" | "simulationManager">,
	mnemonic: string,
	value: boolean | number,
): void {
	const variable = project?.findVariableByMnemonic(mnemonic);
	if (!variable || variable.isReadOnly()) return;
	if (variable.getDirection() === "IN") {
		simulationManager.setPhysicalInputValue(variable.id, value);
	} else {
		simulationManager.setMemoryValue(variable.id, value);
	}
}

/** Runs the actions bound to the named event of a widget. */
export function triggerHmiWidgetEvent(
	hmiManager: Pick<ProjectStoreState["hmiManager"], "executeAction">,
	widget: HmiWidget | undefined,
	eventName: string,
): void {
	const actions = (
		widget?.data as { events?: Record<string, HmiAction[]> } | undefined
	)?.events?.[eventName];
	actions?.forEach((action) => hmiManager.executeAction(action));
}
