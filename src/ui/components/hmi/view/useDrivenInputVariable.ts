"use client";

import { useHmiRuntime } from "./hmi-runtime";
import { isInputDriven } from "@/ui/stores/project/driven-inputs.selector";

/** True when the project variable bound to a widget is an input driven by the linked board or by a 3D scene sensor. */
export default function useDrivenInputVariable(
	mnemonic: string | null | undefined,
): boolean {
	return useHmiRuntime((s) => {
		if (!mnemonic) return false;
		const variable = s.project?.findVariableByMnemonic(mnemonic);
		return !!variable && isInputDriven(s, variable.id);
	});
}
