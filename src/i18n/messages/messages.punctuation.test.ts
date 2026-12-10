import { readdirSync, readFileSync } from "fs";
import { join, relative } from "path";

const MESSAGES_DIR = __dirname;
const SITE_SUFFIX = /\s—\sStudomate$/;

function listJsonFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return listJsonFiles(path);
		return entry.name.endsWith(".json") ? [path] : [];
	});
}

function collectStrings(value: unknown, prefix = ""): [string, string][] {
	if (typeof value === "string") return [[prefix, value]];
	if (value === null || typeof value !== "object") return [];
	return Object.entries(value as Record<string, unknown>).flatMap(
		([key, child]) => collectStrings(child, prefix ? `${prefix}.${key}` : key),
	);
}

describe("ponctuation des messages", () => {
	const entries = listJsonFiles(MESSAGES_DIR).flatMap((file) =>
		collectStrings(JSON.parse(readFileSync(file, "utf8"))).map(
			([key, text]) => [`${relative(MESSAGES_DIR, file)}: ${key}`, text],
		),
	);

	it("parcourt des messages", () => {
		expect(entries.length).toBeGreaterThan(0);
	});

	it("n'utilise pas de tiret cadratin, hors suffixe de titre « — Studomate »", () => {
		const offending = entries
			.filter(([, text]) => text.replace(SITE_SUFFIX, "").includes("—"))
			.map(([location, text]) => `${location} → ${text}`);
		expect(offending).toEqual([]);
	});
});
