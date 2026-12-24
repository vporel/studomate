"use client";

import { useRef } from "react";
import type { FloatingFrame } from "@/persistence/preferences.storage";
import type {
	FloatingBoxPosition,
	FloatingBoxSize,
} from "@/ui/lib/boxes/FloatingBox";

type Frame = {
	position: FloatingBoxPosition | null;
	size: FloatingBoxSize | null;
};

/**
 * Position and size of a floating box, read from the storage each time the box appears and saved
 * once both are known.
 */
export default function useFloatingFrame(
	visible: boolean,
	read: () => FloatingFrame | null,
	write: (frame: FloatingFrame) => void,
) {
	const frame = useRef<Frame | null>(null);
	if (!visible) frame.current = null;
	else if (!frame.current) {
		const stored = read();
		frame.current = {
			position: stored && { x: stored.x, y: stored.y },
			size: stored && { width: stored.width, height: stored.height },
		};
	}
	const remember = (next: Partial<Frame>) => {
		const current = { ...frame.current!, ...next };
		frame.current = current;
		if (current.position && current.size) {
			write({ ...current.position, ...current.size });
		}
	};

	return {
		position: frame.current?.position ?? null,
		size: frame.current?.size ?? null,
		onPositionChange: (position: FloatingBoxPosition) =>
			remember({ position }),
		onSizeChange: (size: FloatingBoxSize) => remember({ size }),
	};
}
