"use client";

import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import type { ProjectStoreState } from "@/ui/stores/project/project.store.types";
import { createContext, useContext } from "react";

/** What a widget reads while it is displayed. */
export type HmiRuntimeState = Pick<
	ProjectStoreState,
	| "project"
	| "simulationVariablesStatesByMnemonic"
	| "hardwareLink"
	| "scene3dDrivenInputIds"
>;

export type HmiRuntimeHook = <T>(selector: (state: HmiRuntimeState) => T) => T;

/**
 * Where the widgets read their values, when there is no project store around them: the HMI tab of
 * the browser. `null` in the editor. The hook provided must not change during a mount.
 */
export const HmiRuntimeContext = createContext<HmiRuntimeHook | null>(null);

export function useHmiRuntime<T>(
	selector: (state: HmiRuntimeState) => T,
): T {
	const useRuntime: HmiRuntimeHook =
		useContext(HmiRuntimeContext) ?? useProjectStore;
	return useRuntime(selector);
}
