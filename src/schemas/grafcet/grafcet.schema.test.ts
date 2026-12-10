import { GRAFCET_ELEMENT_TYPES } from "./element.schema";
import ConnectionBuilder from "./builders/connection.builder";
import Connection from "./connection.schema";
import Grafcet from "./grafcet.schema";
import Program from "../program/program.schema";

/**
 * Ces tests portent sur l'invariant introduit en §1.6 : une table unique pilote la
 * correspondance type d'élément → collection, et les trois opérations qui l'utilisent
 * (`getTypeToElementsMap`, `copy`, `createFromJSON`).
 *
 * Ils sont écrits pour rester valables quand un type d'élément sera ajouté : ils parcourent
 * `GRAFCET_ELEMENT_TYPES` au lieu d'énumérer les types à la main — ce qui était précisément
 * le défaut corrigé.
 */
function grafcetWithOneElementOfEachType(): Grafcet {
	const grafcet = new Grafcet("g1", "Grafcet");
	GRAFCET_ELEMENT_TYPES.forEach((type, index) => {
		grafcet.addElements([
			{
				type,
				id: `${type}-1`,
				data: {},
				position: { x: index, y: index },
			},
		]);
	});
	return grafcet;
}

describe("Grafcet — table des collections d'éléments", () => {
	describe("getTypeToElementsMap", () => {
		it("couvre tous les types déclarés", () => {
			const map = new Grafcet("g1", "G").getTypeToElementsMap();

			expect(Object.keys(map).sort()).toEqual(
				[...GRAFCET_ELEMENT_TYPES].sort(),
			);
		});

		it("expose les éléments réellement portés par le grafcet (par type, en tableau)", () => {
			const grafcet = grafcetWithOneElementOfEachType();
			const map = grafcet.getTypeToElementsMap();

			expect(map.step).toEqual(Object.values(grafcet.steps));
			expect(map.step[0]).toBe(Object.values(grafcet.steps)[0]);
			expect(map.comment).toEqual(Object.values(grafcet.comments));
		});
	});

	describe("getElementsByType / getElementById", () => {
		it("retrouve un élément de chaque type", () => {
			const grafcet = grafcetWithOneElementOfEachType();

			for (const type of GRAFCET_ELEMENT_TYPES) {
				expect(grafcet.getElementsByType(type)).toHaveLength(1);
				expect(grafcet.getElementById(`${type}-1`)).toBeDefined();
				expect(grafcet.getElementByIdAndType(`${type}-1`, type)).toBeDefined();
			}
		});

		it("retourne undefined pour un identifiant inconnu", () => {
			expect(
				grafcetWithOneElementOfEachType().getElementById("inexistant"),
			).toBeUndefined();
		});

		it("getAllElements rassemble un élément par type", () => {
			expect(grafcetWithOneElementOfEachType().getAllElements()).toHaveLength(
				GRAFCET_ELEMENT_TYPES.length,
			);
		});
	});

	describe("copy", () => {
		it("copie en profondeur chaque type d'élément", () => {
			const original = grafcetWithOneElementOfEachType();
			const copie = original.copy();

			for (const type of GRAFCET_ELEMENT_TYPES) {
				const source = original.getElementById(`${type}-1`)!;
				const copié = copie.getElementById(`${type}-1`)!;
				expect(copié).toBeDefined();
				expect(copié).not.toBe(source); // instance distincte
				expect(copié.id).toBe(source.id);
				expect(copié.type).toBe(source.type);
			}
		});

		it("isole la copie : modifier l'original ne la touche pas", () => {
			const original = grafcetWithOneElementOfEachType();
			const copie = original.copy();

			original.getElementById("step-1")!.position = { x: 999, y: 999 };

			expect(copie.getElementById("step-1")!.position).not.toEqual({
				x: 999,
				y: 999,
			});
		});

		it("preserves excludedFromExecution", () => {
			const original = new Grafcet("g1", "G");
			expect(original.copy().excludedFromExecution).toBe(false);
			original.excludedFromExecution = true;
			expect(original.copy().excludedFromExecution).toBe(true);
		});
	});

	describe("createFromJSON", () => {
		it("restitue un élément de chaque type", () => {
			const original = grafcetWithOneElementOfEachType();

			const restitué = Grafcet.createFromJSON(JSON.stringify(original));

			for (const type of GRAFCET_ELEMENT_TYPES) {
				const élément = restitué.getElementById(`${type}-1`);
				expect(élément).toBeDefined();
				expect(élément!.type).toBe(type);
			}
		});

		it("produit de vraies instances de schéma, pas des objets nus", () => {
			const original = grafcetWithOneElementOfEachType();

			const restitué = Grafcet.createFromJSON(JSON.stringify(original));

			// `copy` n'existe que sur les instances de schéma
			expect(typeof restitué.getElementById("step-1")!.copy).toBe("function");
		});

		it("tolère un grafcet dont les collections sont absentes", () => {
			const restitué = Grafcet.createFromJSON(
				JSON.stringify({ id: "g1", name: "G" }),
			);

			expect(restitué.getAllElements()).toEqual([]);
			expect(restitué.connections).toEqual([]);
		});

		it("restores excludedFromExecution, and defaults to false when absent from the JSON", () => {
			const original = new Grafcet("g1", "G");
			original.excludedFromExecution = true;
			expect(
				Grafcet.createFromJSON(JSON.stringify(original)).excludedFromExecution,
			).toBe(true);

			expect(
				Grafcet.createFromJSON(JSON.stringify({ id: "g2", name: "G2" }))
					.excludedFromExecution,
			).toBe(false);
		});
	});

	describe("removeElements", () => {
		it("supprime l'élément et retire en cascade les connexions qui le référencent", () => {
			const grafcet = grafcetWithOneElementOfEachType();
			grafcet.addConnections([
				new Connection(
					"c1",
					{ type: "step", id: "step-1", handle: "s" },
					{ type: "transition", id: "transition-1", handle: "t" },
				),
			]);

			grafcet.removeElements([{ type: "step", id: "step-1" }]);

			expect(grafcet.getElementById("step-1")).toBeUndefined();
			expect(grafcet.connections).toEqual([]);
		});

		it("ignore un identifiant inconnu sans lever", () => {
			const grafcet = grafcetWithOneElementOfEachType();

			expect(() =>
				grafcet.removeElements([{ type: "step", id: "inexistant" }]),
			).not.toThrow();
			expect(grafcet.getElementsByType("step")).toHaveLength(1);
		});
	});

	describe("addConnections", () => {
		it("lève quand l'élément source est manquant", () => {
			const grafcet = grafcetWithOneElementOfEachType();
			const connection = new Connection(
				"c1",
				{ type: "step", id: "inexistant", handle: "s" },
				{ type: "transition", id: "transition-1", handle: "t" },
			);

			expect(() => grafcet.addConnections([connection])).toThrow(/source/);
		});

		it("lève quand l'élément cible est manquant", () => {
			const grafcet = grafcetWithOneElementOfEachType();
			const connection = new Connection(
				"c1",
				{ type: "step", id: "step-1", handle: "s" },
				{ type: "transition", id: "inexistant", handle: "t" },
			);

			expect(() => grafcet.addConnections([connection])).toThrow(/target/);
		});

		it("n'ajoute pas de doublon pour une connexion source/cible déjà existante", () => {
			const grafcet = grafcetWithOneElementOfEachType();
			const connection = new Connection(
				"c1",
				{ type: "step", id: "step-1", handle: "s" },
				{ type: "transition", id: "transition-1", handle: "t" },
			);

			grafcet.addConnections([connection]);
			grafcet.addConnections([connection]);

			expect(grafcet.connections).toHaveLength(1);
		});
	});

	describe("updateConnections", () => {
		it("remplace la connexion de même source/cible", () => {
			const grafcet = grafcetWithOneElementOfEachType();
			const original = new Connection(
				"c1",
				{ type: "step", id: "step-1", handle: "s" },
				{ type: "transition", id: "transition-1", handle: "t" },
				{ points: [] },
			);
			grafcet.addConnections([original]);

			const updated = new Connection(
				"c1",
				{ type: "step", id: "step-1", handle: "s" },
				{ type: "transition", id: "transition-1", handle: "t" },
				{ points: [[1, 2]] },
			);
			grafcet.updateConnections([updated]);

			expect(
				grafcet.getConnection("step-1", "transition-1")?.data.points,
			).toEqual([[1, 2]]);
		});

		it("ignore une connexion dont la paire source/cible n'existe pas", () => {
			const grafcet = grafcetWithOneElementOfEachType();
			const inconnue = new Connection(
				"c1",
				{ type: "step", id: "step-1", handle: "s" },
				{ type: "transition", id: "transition-1", handle: "t" },
			);

			expect(() => grafcet.updateConnections([inconnue])).not.toThrow();
			expect(grafcet.connections).toEqual([]);
		});
	});

	describe("removeConnections", () => {
		it("retire la connexion correspondant à la paire source/cible", () => {
			const grafcet = grafcetWithOneElementOfEachType();
			grafcet.addConnections([
				new Connection(
					"c1",
					{ type: "step", id: "step-1", handle: "s" },
					{ type: "transition", id: "transition-1", handle: "t" },
				),
			]);

			grafcet.removeConnections([
				{ sourceId: "step-1", targetId: "transition-1" },
			]);

			expect(grafcet.connections).toEqual([]);
		});
	});
});

describe("Grafcet : vide", () => {
	it("is empty until it holds an element", () => {
		const grafcet = new Grafcet("g1", "Grafcet");
		expect(grafcet.isEmpty()).toBe(true);

		grafcet.addElements([
			{
				type: "step",
				id: "s0",
				data: { number: 0, initial: true },
				position: { x: 0, y: 0 },
			},
		]);

		expect(grafcet.isEmpty()).toBe(false);
	});

	it("is skipped while empty", () => {
		expect(new Grafcet("g1", "Grafcet").isSkippedWhenEmpty()).toBe(true);
	});
});

describe("Grafcet : étapes initiales", () => {
	function grafcetWithSteps(initials: (boolean | undefined)[]): Grafcet {
		const grafcet = new Grafcet("g1", "Grafcet");
		grafcet.addElements(
			initials.map((initial, i) => ({
				type: "step" as const,
				id: `s${i}`,
				data: { number: i, initial },
				position: { x: i, y: i },
			})),
		);
		return grafcet;
	}

	it("returns no initial step when there is no step", () => {
		const grafcet = new Grafcet("g1", "Grafcet");
		expect(grafcet.getInitialSteps()).toEqual([]);
	});

	it("ignores steps whose initial flag is false or undefined", () => {
		const grafcet = grafcetWithSteps([false, undefined]);
		expect(grafcet.getInitialSteps()).toEqual([]);
	});

	it("returns the single initial step", () => {
		const grafcet = grafcetWithSteps([false, true, undefined]);
		expect(grafcet.getInitialSteps().map((s) => s.id)).toEqual(["s1"]);
	});

	it("returns every initial step", () => {
		const grafcet = grafcetWithSteps([true, false, true]);
		expect(grafcet.getInitialSteps().map((s) => s.id)).toEqual(["s0", "s2"]);
	});
});

describe("Grafcet : graphe et réseaux", () => {
	/** Builds a grafcet from steps, transitions, referrals and `[from, to]` links. */
	function build(
		steps: number[],
		links: [string, string][],
		referrals: Record<string, number | ""> = {},
	): Grafcet {
		const grafcet = new Grafcet("g1", "Grafcet");
		const typeOf = (id: string) =>
			id.startsWith("t")
				? ("transition" as const)
				: id.startsWith("r")
					? ("step-referral-source" as const)
					: ("step" as const);
		const transitionIds = [...new Set(links.flat())].filter(
			(id) => typeOf(id) === "transition",
		);
		const position = { x: 0, y: 0 };
		grafcet.addElements([
			...steps.map((number) => ({
				type: "step" as const,
				id: `s${number}`,
				data: { number },
				position,
			})),
			...transitionIds.map((id) => ({
				type: "transition" as const,
				id,
				data: { expression: "" },
				position,
			})),
			...Object.entries(referrals).map(([id, targetStepNumber]) => ({
				type: "step-referral-source" as const,
				id,
				data: { targetStepNumber },
				position,
			})),
		]);
		grafcet.addConnections(
			links.map(
				([from, to], i) =>
					new Connection(
						`c${i}`,
						{ type: typeOf(from), id: from, handle: "source:successor" },
						{ type: typeOf(to), id: to, handle: "target:predecessor" },
					),
			),
		);
		return grafcet;
	}

	const toArcs = (grafcet: Grafcet) =>
		[...grafcet.getFlowGraph({})]
			.flatMap(([from, tos]) => [...tos].map((to) => `${from}>${to}`))
			.sort();

	const toNetworks = (grafcet: Grafcet) =>
		grafcet
			.getStepNetworks({})
			.map((network) => network.map((s) => s.id).sort());

	const twoColumns = () =>
		build(
			[0, 1, 2],
			[
				["s0", "t0"],
				["t0", "s1"],
				["s1", "t1"],
				["t1", "r2"],
				["s2", "t2"],
				["t2", "r0"],
			],
			{ r2: 2, r0: 0 },
		);

	it("follows the connections only when there is no referral", () => {
		const grafcet = build(
			[0, 1],
			[
				["s0", "t0"],
				["t0", "s1"],
			],
		);
		expect(toArcs(grafcet)).toEqual(["s0>t0", "t0>s1"]);
	});

	it("adds an arc from a source referral to the step it designates", () => {
		expect(toArcs(twoColumns())).toEqual(
			expect.arrayContaining(["r2>s2", "r0>s0"]),
		);
	});

	it("ignores a referral without a number or designating a missing step", () => {
		const grafcet = build(
			[0],
			[
				["s0", "t0"],
				["t0", "r1"],
				["t0", "r2"],
			],
			{ r1: "", r2: 42 },
		);
		expect(toArcs(grafcet)).toEqual(["s0>t0", "t0>r1", "t0>r2"]);
	});

	it("has a single network for a single sequence", () => {
		const grafcet = build(
			[0, 1],
			[
				["s0", "t0"],
				["t0", "s1"],
			],
		);
		expect(toNetworks(grafcet)).toEqual([["s0", "s1"]]);
	});

	it("separates two independent sequences", () => {
		const grafcet = build(
			[0, 1, 10, 11],
			[
				["s0", "t0"],
				["t0", "s1"],
				["s10", "t10"],
				["t10", "s11"],
			],
		);
		expect(toNetworks(grafcet)).toEqual([
			["s0", "s1"],
			["s10", "s11"],
		]);
	});

	it("merges two columns linked by referrals into one network", () => {
		expect(toNetworks(twoColumns())).toEqual([["s0", "s1", "s2"]]);
	});

	it("gives an isolated step its own network", () => {
		const grafcet = build(
			[0, 1, 5],
			[
				["s0", "t0"],
				["t0", "s1"],
			],
		);
		expect(toNetworks(grafcet)).toEqual([["s0", "s1"], ["s5"]]);
	});
});

describe("Grafcet.getStepByNumber", () => {
	const grafcet = new Grafcet("g1", "Grafcet");
	grafcet.addElements([
		{ type: "step", id: "s0", data: { number: 0 }, position: { x: 0, y: 0 } },
		{ type: "step", id: "s3", data: { number: 3 }, position: { x: 0, y: 1 } },
		{ type: "step", id: "sx", data: { number: "" }, position: { x: 0, y: 2 } },
	]);

	it("returns the step carrying the number, zero included", () => {
		expect(grafcet.getStepByNumber(3)?.id).toBe("s3");
		expect(grafcet.getStepByNumber(0)?.id).toBe("s0");
	});

	it("returns undefined when no step carries the number", () => {
		expect(grafcet.getStepByNumber(7)).toBeUndefined();
	});

	it.each(["", null, undefined] as const)(
		"returns undefined for the empty value %p, even when a step has no number",
		(value) => {
			expect(grafcet.getStepByNumber(value)).toBeUndefined();
		},
	);
});

describe("Grafcet — claimsMnemonic", () => {
	it("ne réserve aucun nom, pas même celui d'une variable d'étape", () => {
		const grafcet: Program = new Grafcet("g1", "Grafcet");

		expect(grafcet.claimsMnemonic("X1")).toBe(false);
		expect(grafcet.claimsMnemonic("Tempo")).toBe(false);
	});
});

describe("Grafcet.translateContent", () => {
	function grafcetWithLinks(): Grafcet {
		const grafcet = new Grafcet("g1", "Grafcet");
		grafcet.addElements([
			{ type: "step", id: "s1", data: {}, position: { x: 100, y: 100 } },
		]);
		const link = (id: string) =>
			new ConnectionBuilder()
				.id(id)
				.source("step", "s1", "source:successor")
				.target("step", "s1", "target:predecessor")
				.build();
		const bent = link("bent");
		bent.data = { points: [[50, 200]] };
		const bare = link("bare");
		bare.data = undefined as never;
		grafcet.connections = [bent, link("straight"), bare];
		return grafcet;
	}

	it("moves the elements and the bends by the offset", () => {
		const grafcet = grafcetWithLinks();

		grafcet.translateContent({ x: 10, y: -20 });

		expect(grafcet.steps.s1.position).toEqual({ x: 110, y: 80 });
		expect(grafcet.connections[0].data.points).toEqual([[60, 180]]);
	});

	it("leaves the links without bends as they were", () => {
		const grafcet = grafcetWithLinks();
		const before = JSON.stringify(grafcet.connections.slice(1));

		grafcet.translateContent({ x: 10, y: 10 });

		expect(JSON.stringify(grafcet.connections.slice(1))).toBe(before);
		expect(grafcet.connections[2].data).toBeUndefined();
	});

	it("changes nothing with a zero offset", () => {
		const grafcet = grafcetWithLinks();
		const before = JSON.stringify(grafcet);

		grafcet.translateContent({ x: 0, y: 0 });

		expect(JSON.stringify(grafcet)).toBe(before);
	});
});
