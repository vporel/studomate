/**
 * @jest-environment jsdom
 */
import { renderHook } from "@testing-library/react";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import useProjectPrograms from "./useProjectPrograms";

jest.mock("@/ui/components/projects/ProjectContext");

describe("useProjectPrograms", () => {
	afterEach(() => {
		jest.clearAllMocks();
	});

	it("returns an empty array when there is no project", () => {
		(useProjectStore as unknown as jest.Mock).mockImplementation(
			(selector: any) => selector({ project: null }),
		);
		const { result } = renderHook(() => useProjectPrograms());
		expect(result.current).toEqual([]);
	});

	it("sorts by type first (ladder before grafcet), then by name", () => {
		const mockState = {
			project: {
				grafcets: {
					g1: new Grafcet("g1", "Zebra"),
					g2: new Grafcet("g2", "Apple"),
				},
				ladders: {
					l1: { id: "l1", name: "Mango" },
					l2: { id: "l2", name: "Banana" },
				},
			},
		};

		(useProjectStore as unknown as jest.Mock).mockImplementation(
			(selector: any) => selector(mockState),
		);

		const { result } = renderHook(() => useProjectPrograms());

		expect(result.current).toEqual([
			{ id: "l2", name: "Banana", type: "ladder", depth: 0 },
			{ id: "l1", name: "Mango", type: "ladder", depth: 0 },
			{ id: "g2", name: "Apple", type: "grafcet", depth: 0 },
			{ id: "g1", name: "Zebra", type: "grafcet", depth: 0 },
		]);
	});

	const renderProgramsOf = (grafcets: Grafcet[]) => {
		const byId = Object.fromEntries(grafcets.map((g) => [g.id, g]));
		const mockState = {
			project: { grafcets: byId, ladders: {}, programs: byId },
		};
		(useProjectStore as unknown as jest.Mock).mockImplementation(
			(selector: any) => selector(mockState),
		);
		return renderHook(() => useProjectPrograms()).result.current;
	};
	const expansion = (
		id: string,
		macroNumber: number,
		macros: Record<string, string> = {},
	) => buildMacroGrafcet({ id, macroNumber, macros, transitions: [] });

	it("lists each linked expansion under its owner, the unlinked ones at the root", () => {
		const programs = renderProgramsOf([
			expansion("a-orphan", 9),
			expansion("deep", 3),
			expansion("sub", 2, { m: "deep" }),
			buildMacroGrafcet({ id: "main", macros: { m: "sub" }, transitions: [] }),
		]);

		expect(programs.map((p) => [p.id, p.depth, p.macro])).toEqual([
			["a-orphan", 0, { number: 9, linked: false }],
			["main", 0, undefined],
			["sub", 1, { number: 2, linked: true }],
			["deep", 2, { number: 3, linked: true }],
		]);
	});

	it("still lists expansions that only contain each other", () => {
		const programs = renderProgramsOf([
			expansion("a", 1, { m: "b" }),
			expansion("b", 2, { m: "a" }),
		]);

		expect(programs.map((p) => p.id)).toEqual(["a", "b"]);
	});

	it("place le Main avant les ladders standards, quel que soit son nom", () => {
		const mockState = {
			project: {
				grafcets: {},
				ladders: {
					l1: { id: "l1", name: "Zebra", role: "standard" },
					l2: { id: "l2", name: "Main", role: "main" },
					l3: { id: "l3", name: "Apple", role: "standard" },
				},
			},
		};

		(useProjectStore as unknown as jest.Mock).mockImplementation(
			(selector: any) => selector(mockState),
		);

		const { result } = renderHook(() => useProjectPrograms());

		expect(result.current.map((p) => p.id)).toEqual(["l2", "l3", "l1"]);
	});
});
