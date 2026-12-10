import { PROJECT_SCHEMA_VERSION } from "@/schemas/project/project.schema";
import { ProjectMigration, UNVERSIONED } from "./migration";
import v0ToV1 from "./v0-to-v1";
import v1ToV2 from "./v1-to-v2";
import v2ToV3 from "./v2-to-v3";
import v3ToV4 from "./v3-to-v4";
import v4ToV5 from "./v4-to-v5";
import v5ToV6 from "./v5-to-v6";
import v6ToV7 from "./v6-to-v7";

/**
 * Les migrations, dans l'ordre. Ajouter un saut de version consiste à ajouter un fichier et
 * une ligne ici, puis à incrémenter `PROJECT_SCHEMA_VERSION` dans le schéma du projet.
 */
const MIGRATIONS: ProjectMigration[] = [
	v0ToV1,
	v1ToV2,
	v2ToV3,
	v3ToV4,
	v4ToV5,
	v5ToV6,
	v6ToV7,
];

/**
 * Amène un projet brut à la version courante de sa forme.
 *
 * La version est portée par le projet lui-même, donc cette fonction sert **tous** les
 * supports : stockage local, fichier exporté, et demain une base de données. Aucun d'eux n'a
 * à connaître les migrations.
 *
 * Chaque étape est déclenchée sur la version réellement courante (relue après l'étape
 * précédente), et doit faire progresser `schemaVersion` — sinon la chaîne est rompue et on
 * lève plutôt que de produire un projet à moitié migré.
 *
 * @param raw Projet tel que lu, de forme non garantie
 * @param migrations Chaîne de migrations à appliquer — paramétrable pour les tests uniquement
 * @returns Le projet à la version courante, et la version d'où il vient
 */
export function migrateProject(
	raw: unknown,
	migrations: ProjectMigration[] = MIGRATIONS,
): {
	project: unknown;
	from: number;
} {
	const from = readVersion(raw);
	if (from === null) {
		throw new Error(
			"schemaVersion illisible : ni absent, ni un entier positif.",
		);
	}
	let current = raw as Record<string, unknown>;
	let currentVersion = from;
	for (const migration of migrations) {
		if (migration.from !== currentVersion) continue;
		current = migration.migrate(current);
		const nextVersion = readVersion(current);
		if (nextVersion === null || nextVersion <= currentVersion) {
			throw new Error(
				`Migration depuis la version ${migration.from} : schemaVersion n'a pas progressé (${currentVersion} → ${nextVersion}).`,
			);
		}
		currentVersion = nextVersion;
	}
	return { project: current, from };
}

/**
 * @returns true si le projet vient d'une version postérieure à celle que cette application
 * sait lire. On préfère alors le laisser intact et refuser de l'ouvrir plutôt que de
 * l'interpréter partiellement — et de le réécrire abîmé.
 */
export function isFromNewerVersion(raw: unknown): boolean {
	const version = readVersion(raw);
	return version !== null && version > PROJECT_SCHEMA_VERSION;
}

/**
 * Absent : projet d'avant le versionnement. Présent : un entier positif ou nul. `null` pour toute
 * autre valeur (texte, décimal, négatif, `null`, `NaN`) : ce n'est pas une version qu'on sait
 * rejouer, et la traiter comme « non versionné » rejouerait toute la chaîne sur un projet à jour.
 */
function readVersion(raw: unknown): number | null {
	const version = (raw as { schemaVersion?: unknown })?.schemaVersion;
	if (version === undefined) return UNVERSIONED;
	return Number.isInteger(version) && (version as number) >= 0
		? (version as number)
		: null;
}
