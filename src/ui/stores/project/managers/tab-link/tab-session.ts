import { createRandomId } from "@/ids";
import {
	getStoredScene3dSessionId,
	setStoredScene3dSessionId,
} from "@/persistence/scene3d-session.storage";

const LOCK_NAME_PREFIX = "studomate:3d-scene-session";

const lockName = (id: string) => `${LOCK_NAME_PREFIX}:${id}`;

/** Holds the lock until the page is destroyed, when the browser releases it. */
function holdSessionLock(id: string, options?: LockOptions): void {
	void navigator.locks.request(
		lockName(id),
		options ?? {},
		() => new Promise<void>(() => {}),
	);
}

let pageSessionId: string | null = null;

/**
 * One session id per page. `sessionStorage` is copied when a tab is duplicated, so the stored
 * id is only kept if no other live tab holds its lock; otherwise the page switches to a new id.
 * The id returned before the lock answers (a few ms after page load) is the candidate one.
 */
export default function claimPageSession(): string {
	if (pageSessionId) return pageSessionId;
	const stored = getStoredScene3dSessionId();
	const candidate = stored ?? createRandomId();
	pageSessionId = candidate;
	if (!stored) setStoredScene3dSessionId(candidate);
	if (typeof navigator === "undefined" || !navigator.locks) return candidate;
	void navigator.locks.request(
		lockName(candidate),
		{ ifAvailable: true },
		(lock) => {
			if (lock) return new Promise<void>(() => {});
			const fresh = createRandomId();
			pageSessionId = fresh;
			setStoredScene3dSessionId(fresh);
			holdSessionLock(fresh);
			return undefined;
		},
	);
	return candidate;
}
