import { readdirSync, readFileSync } from "fs";
import { join, relative } from "path";

export const ROOT = join(__dirname, "..", "..");

const SKIPPED_DIRS = new Set([
	"node_modules",
	".next",
	"coverage",
	"out",
	"build",
]);

export function listFiles(
	dir: string,
	accept: (name: string) => boolean,
): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		if (SKIPPED_DIRS.has(entry.name)) return [];
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return listFiles(path, accept);
		return accept(entry.name) ? [path] : [];
	});
}

export function readSource(path: string): string {
	return readFileSync(path, "utf8");
}

export function fromRoot(path: string): string {
	return relative(ROOT, path);
}
