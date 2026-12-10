import { ProjectMigration } from "./migration";

type RawElements = Record<string, { data?: Record<string, unknown> }>;

/** Sets the kind on every referral of the collection, which a program may not have at all. */
function addReferralKind(
	program: Record<string, unknown>,
	collection: string,
	kindField: string,
): void {
	const referrals = program[collection] as RawElements | undefined;
	if (!referrals) return;
	program[collection] = Object.fromEntries(
		Object.entries(referrals).map(([id, referral]) => [
			id,
			{ ...referral, data: { ...referral?.data, [kindField]: "step" } },
		]),
	);
}

function migrateProgram(program: unknown): unknown {
	if (!program || typeof program !== "object") return program;
	if ((program as Record<string, unknown>).type !== "grafcet") return program;
	const migrated: Record<string, unknown> = {
		...(program as Record<string, unknown>),
		role: "standard",
		macroNumber: "",
		macroSteps: {},
	};
	addReferralKind(migrated, "stepsReferralsSources", "targetKind");
	addReferralKind(migrated, "stepsReferralsTargets", "sourceKind");
	return migrated;
}

/**
 * Grafcets get macro-steps: a role, a macro number and a macro-step collection. A referral now
 * says what its number designates, which was always a step.
 */
const v6ToV7: ProjectMigration = {
	from: 6,
	description:
		"Add grafcet macro-steps (role, macroNumber, macroSteps) and the kind designated by step referrals",
	migrate: (project) => {
		const programs = project.programs;
		if (!programs || typeof programs !== "object")
			return { ...project, schemaVersion: 7 };
		const migrated = Object.fromEntries(
			Object.entries(programs).map(([id, program]) => [
				id,
				migrateProgram(program),
			]),
		);
		return { ...project, programs: migrated, schemaVersion: 7 };
	},
};

export default v6ToV7;
