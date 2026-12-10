import { deepObjectsComparison } from "@/lib/object";
import type Project from "@/schemas/project/project.schema";
import type { ProjectStoreState } from "../project.store";

type ProgramManagers = Pick<
	ProjectStoreState,
	"grafcetsManager" | "laddersManager" | "hmiManager"
>;

/**
 * Makes the mounted editors adopt the programs and pages of the project: a mounted store holds
 * its own copy and would push a stale one back over what a project-level change rewrote.
 */
export function syncMountedPrograms(state: ProgramManagers): void {
	state.grafcetsManager.syncMountedStoresFromProject();
	state.laddersManager.syncMountedStoresFromProject();
	state.hmiManager.syncMountedStoresFromProject();
}

/**
 * Drops the histories of the programs whose content differs between two states of the project:
 * their snapshots hold what was rewritten (old mnemonics, numbers, keywords). The others keep
 * theirs.
 */
export function clearRewrittenProgramsCommandsStacks(
	state: ProgramManagers,
	newProject: Project,
	previous: Project,
): void {
	const changedIds = <T extends { id: string }>(
		current: T[],
		before: (id: string) => T | undefined,
	) =>
		current
			.filter((item) => {
				const old = before(item.id);
				return !old || !deepObjectsComparison(old, item);
			})
			.map((item) => item.id);
	state.grafcetsManager.clearCommandsStacksOf(
		changedIds(Object.values(newProject.grafcets), (id) =>
			previous.getGrafcet(id),
		),
	);
	state.laddersManager.clearCommandsStacksOf(
		changedIds(Object.values(newProject.ladders), (id) =>
			previous.getLadder(id),
		),
	);
	state.hmiManager.clearCommandsStacksOf(
		changedIds(Object.values(newProject.hmiPages), (id) =>
			previous.getHmiPage(id),
		),
	);
}

/** The editors adopt a project whose programs were rewritten, and the stale histories go. */
export default function adoptRewrittenPrograms(
	state: ProgramManagers,
	newProject: Project,
	previous: Project,
): void {
	syncMountedPrograms(state);
	clearRewrittenProgramsCommandsStacks(state, newProject, previous);
}
