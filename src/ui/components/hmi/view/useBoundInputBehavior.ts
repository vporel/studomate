"use client";

import { InputBehavior } from "@/schemas/variable/input-behavior";
import { useHmiRuntime } from "./hmi-runtime";

/** Behavior of the project variable bound to a widget, `null` when unbound, undeclared or
 * without behavior. */
export default function useBoundInputBehavior(
	mnemonic: string | null | undefined,
): InputBehavior | null {
	return useHmiRuntime((s) =>
		mnemonic
			? (s.project?.findVariableByMnemonic(mnemonic)?.behavior ?? null)
			: null,
	);
}
