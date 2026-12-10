import Program from "@/schemas/program/program.schema";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";

const grafcet = (id: string, macros: Record<string, string> = {}) =>
	buildMacroGrafcet({ id, macros, transitions: [] });
const expansion = (
	id: string,
	macroNumber: number,
	macros: Record<string, string> = {},
) => buildMacroGrafcet({ id, macroNumber, macros, transitions: [] });
const byId = (...programs: Program[]) =>
	Object.fromEntries(programs.map((p) => [p.id, p]));

describe("Grafcet as a macro expansion", () => {
	const inner = expansion("inner", 2);
	const outer = expansion("outer", 1, { mi: "inner" });
	const main = grafcet("main", { mo: "outer" });
	const orphan = expansion("orphan", 7);
	const programs = byId(main, outer, inner, orphan);
	const executed = (id: string, among = programs) =>
		among[id].isExecutedAmong(among);

	it("executes an expansion reached from an executed grafcet, however deep", () => {
		expect(executed("outer")).toBe(true);
		expect(executed("inner")).toBe(true);
	});

	it("leaves an orphan expansion out", () => {
		expect(executed("orphan")).toBe(false);
	});

	it("follows the exclusion of the calling grafcet", () => {
		const excluded = grafcet("main", { mo: "outer" });
		excluded.excludedFromExecution = true;
		const among = byId(excluded, outer, inner);

		expect(executed("outer", among)).toBe(false);
		expect(executed("inner", among)).toBe(false);
	});

	it("leaves out expansions that only reach each other", () => {
		const a = expansion("a", 2, { m: "b" });
		const b = expansion("b", 3, { m: "a" });

		expect(executed("a", byId(a, b))).toBe(false);
	});

	it("forbids excluding an expansion on its own", () => {
		expect(outer.canBeExcludedFromExecution()).toBe(false);
		expect(main.canBeExcludedFromExecution()).toBe(true);
	});
});
