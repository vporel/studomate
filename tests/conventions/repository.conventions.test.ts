import { join } from "path";
import { fromRoot, listFiles, readSource, ROOT } from "./repository-files";
import { isBarrelFile, needsJsdomPragma } from "./rules";

const CONVENTION_TESTS_DIR = __dirname;

describe("conventions du dépôt", () => {
	it("aucun index.ts ne réexporte d'autres modules (pas de barrel)", () => {
		const offending = listFiles(join(ROOT, "src"), (name) =>
			/^index\.tsx?$/.test(name),
		)
			.filter((path) => isBarrelFile(readSource(path)))
			.map(fromRoot);
		expect(offending).toEqual([]);
	});

	it("tout test qui touche au DOM déclare @jest-environment jsdom", () => {
		const offending = [join(ROOT, "src"), join(ROOT, "tests")]
			.flatMap((dir) => listFiles(dir, (name) => /\.test\.tsx?$/.test(name)))
			.filter((path) => !path.startsWith(CONVENTION_TESTS_DIR))
			.filter((path) => needsJsdomPragma(readSource(path)))
			.map(fromRoot);
		expect(offending).toEqual([]);
	});
});
