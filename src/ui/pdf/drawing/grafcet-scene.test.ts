import { createTrafficLightSolution } from "@/templates/traffic-light.template";
import { sceneToSvg } from "@/ui/lib/drawing/backends/svg-backend";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import ActionBuilder from "@/schemas/grafcet/builders/action.builder";
import ConnectionBuilder from "@/schemas/grafcet/builders/connection.builder";
import StepBuilder from "@/schemas/grafcet/builders/step.builder";
import CommentBuilder from "@/schemas/grafcet/builders/comment.builder";
import JunctionAndStartBuilder from "@/schemas/grafcet/builders/junction-and-start.builder";
import JunctionAndEndBuilder from "@/schemas/grafcet/builders/junction-and-end.builder";
import JunctionOrStartBuilder from "@/schemas/grafcet/builders/junction-or-start.builder";
import JunctionOrEndBuilder from "@/schemas/grafcet/builders/junction-or-end.builder";
import StepReferralSourceBuilder from "@/schemas/grafcet/builders/step-referral-source.builder";
import StepReferralTargetBuilder from "@/schemas/grafcet/builders/step-referral-target.builder";
import { DrawOp } from "@/ui/lib/drawing/draw-op";
import grafcetToScene from "./grafcet-scene";
import { GRAFCET_DEFAULT_PAGE_SIZE } from "@/schemas/grafcet/grafcet.schema";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import TransitionBuilder from "@/schemas/grafcet/builders/transition.builder";
import { ActionExecutionMode } from "@/schemas/grafcet/action.schema";
import { estimateTextWidth } from "@/ui/lib/drawing/text-layout";

function firstGrafcet() {
	const project = createTrafficLightSolution();
	return Object.values(project.grafcets)[0];
}

describe("grafcetToScene — feu tricolore", () => {
	it("produit une scène à la taille de la page A4 (pas de zoom au contenu)", () => {
		const scene = grafcetToScene(firstGrafcet());
		// A4 portrait à 96 DPI ≈ 794 × 1123 px.
		expect(scene.width).toBeGreaterThan(700);
		expect(scene.height).toBeGreaterThan(1000);
		// Les éléments gardent leur position d'origine sur la page (étape 0 vers X ≈ 200).
		const step0 = scene.ops.find(
			(o) => o.op === "rect" && o.w === 40 && o.h === 40,
		) as { x: number } | undefined;
		expect(step0!.x).toBeGreaterThan(150);
		for (const op of scene.ops) {
			if (op.op === "polyline")
				for (const [x, y] of op.points) {
					expect(x).toBeGreaterThanOrEqual(0);
					expect(y).toBeGreaterThanOrEqual(0);
				}
		}
	});

	it("dessine un rect par étape et par action, une ligne par transition", () => {
		const scene = grafcetToScene(firstGrafcet());
		const rects = scene.ops.filter((o) => o.op === "rect");
		// 3 étapes (dont l'initiale = 2 rects) + 3 actions = 7
		expect(rects).toHaveLength(7);
		const texts = scene.ops
			.filter((o) => o.op === "text")
			.map((o) => (o as { text: string }).text);
		expect(texts).toEqual(
			expect.arrayContaining([
				"0",
				"1",
				"2",
				"vert",
				"orange",
				"rouge",
				"t0/X0/5s",
			]),
		);
	});

	it("produit une polyline par connexion", () => {
		const grafcet = firstGrafcet();
		const scene = grafcetToScene(grafcet);
		const polylines = scene.ops.filter((o) => o.op === "polyline");
		expect(polylines).toHaveLength(grafcet.connections.length);
	});

	it("la boucle de retour t2 → e0 contourne par la gauche (x minimal < étapes)", () => {
		const grafcet = firstGrafcet();
		const scene = grafcetToScene(grafcet);
		const stepRects = scene.ops.filter(
			(o) => o.op === "rect" && o.w === 40 && o.h === 40,
		) as { x: number }[];
		const minStepX = Math.min(...stepRects.map((r) => r.x));
		const loopPolyline = (
			scene.ops.filter((o) => o.op === "polyline") as {
				points: [number, number][];
			}[]
		).find((p) => p.points.length === 6);
		expect(loopPolyline).toBeDefined();
		const loopMinX = Math.min(...loopPolyline!.points.map((p) => p[0]));
		expect(loopMinX).toBeLessThan(minStepX);
	});

	it("le backend SVG sérialise la scène (snapshot)", () => {
		expect(sceneToSvg(grafcetToScene(firstGrafcet()))).toMatchSnapshot();
	});
});

describe("grafcetToScene: page size", () => {
	const grafcetWithStep = () =>
		new GrafcetBuilder()
			.addStep(new StepBuilder().id("s").number(1).position(100, 100).build())
			.build();

	it("draws the default page of a grafcet without a size", () => {
		const { width, height } = grafcetToScene(grafcetWithStep());

		expect({ width, height }).toEqual(GRAFCET_DEFAULT_PAGE_SIZE);
	});

	it("draws an enlarged page at its own size", () => {
		const grafcet = grafcetWithStep();
		grafcet.setPageSize({ width: 1000, height: 1400 });

		const { width, height } = grafcetToScene(grafcet);

		expect({ width, height }).toEqual({ width: 1000, height: 1400 });
	});
});

describe("grafcetToScene: liaisons d'action", () => {
	it("trace une liaison étape → action horizontalement, sans boucle, quand l'action est plus haute que l'étape", () => {
		const grafcet = new GrafcetBuilder()
			.addStep(new StepBuilder().id("s").number(1).position(100, 200).build())
			.addAction(new ActionBuilder().id("a").position(180, 100).build())
			.addConnection(
				new ConnectionBuilder()
					.id("s->a")
					.source("step", "s", "source:action")
					.target("action", "a", "target:predecessor")
					.build(),
			)
			.build();

		const polyline = grafcetToScene(grafcet).ops.find(
			(o) => o.op === "polyline",
		) as { points: [number, number][] };

		// source (140, 220), cible (180, 120): Z via x = 160
		expect(polyline.points).toEqual([
			[140, 220],
			[160, 220],
			[160, 120],
			[180, 120],
		]);
	});

	it("ajoute une flèche sur le segment montant d'une boucle de retour, et aucune sur une liaison descendante", () => {
		const grafcet = new GrafcetBuilder()
			.addStep(new StepBuilder().id("s0").number(0).position(200, 0).build())
			.addTransition(
				new TransitionBuilder().id("t1").position(200, 100).build(),
			)
			.addConnection(
				new ConnectionBuilder()
					.id("down")
					.source("step", "s0", "source:successor")
					.target("transition", "t1", "target:predecessor")
					.build(),
			)
			.addConnection(
				new ConnectionBuilder()
					.id("loop")
					.source("transition", "t1", "source:successor")
					.target("step", "s0", "target:predecessor")
					.data([
						[220, 180],
						[100, 180],
						[100, -20],
						[220, -20],
					])
					.build(),
			)
			.build();

		const arrows = grafcetToScene(grafcet).ops.filter((o) => o.op === "path");

		expect(arrows).toHaveLength(1);
		expect(arrows[0]).toMatchObject({ fill: "#000000" });
	});

	it("trace une liaison action → action chaînée en droite, du bord droit au bord gauche", () => {
		const grafcet = new GrafcetBuilder()
			.addAction(new ActionBuilder().id("a1").position(180, 100).build())
			.addAction(new ActionBuilder().id("a2").position(300, 100).build())
			.addConnection(
				new ConnectionBuilder()
					.id("a1->a2")
					.source("action", "a1", "source:next")
					.target("action", "a2", "target:predecessor")
					.build(),
			)
			.build();

		const polyline = grafcetToScene(grafcet).ops.find(
			(o) => o.op === "polyline",
		) as { points: [number, number][] };

		// action 100 × 40: a1 right edge (280, 120), a2 left edge (300, 120)
		expect(polyline.points).toEqual([
			[280, 120],
			[300, 120],
		]);
	});
});

describe("grafcetToScene: commentaires, renvois et divergences", () => {
	type LineOp = Extract<DrawOp, { op: "line" }>;
	type TextOp = Extract<DrawOp, { op: "text" }>;
	const lines = (ops: DrawOp[]) =>
		ops.filter((o): o is LineOp => o.op === "line");
	const texts = (ops: DrawOp[]) =>
		ops.filter((o): o is TextOp => o.op === "text");

	function sceneOf(...builders: ((b: GrafcetBuilder) => GrafcetBuilder)[]) {
		return grafcetToScene(
			builders.reduce((b, add) => add(b), new GrafcetBuilder()).build(),
		);
	}

	it("dessine le texte d'un commentaire dans un cadre en pointillés", () => {
		const scene = sceneOf((b) =>
			b.addComment(
				new CommentBuilder()
					.id("c")
					.text("Attention")
					.position(50, 60)
					.dimensions(120, 40)
					.build(),
			),
		);

		const frame = scene.ops.find((o) => o.op === "rect") as {
			x: number;
			y: number;
			dash?: number[];
		};
		expect(frame.dash).toBeDefined();
		expect(texts(scene.ops).map((t) => t.text)).toEqual(["Attention"]);
		expect(texts(scene.ops)[0]).toMatchObject({
			x: frame.x + 5,
			y: frame.y + 6,
		});
	});

	it("dessine le numéro de l'étape visée sous un tenant de renvoi", () => {
		const scene = sceneOf((b) =>
			b.addStepReferralSource(
				new StepReferralSourceBuilder()
					.id("rs")
					.targetStepNumber(7)
					.position(100, 100)
					.dimensions(30, 60)
					.build(),
			),
		);

		expect(texts(scene.ops)).toEqual([
			expect.objectContaining({ text: "7", x: 115, y: 158 }),
		]);
		expect(lines(scene.ops)).toHaveLength(1);
		expect(scene.ops.filter((o) => o.op === "polyline")).toHaveLength(1);
	});

	it("dessine le numéro de l'étape source au-dessus d'un aboutissant de renvoi", () => {
		const scene = sceneOf((b) =>
			b.addStepReferralTarget(
				new StepReferralTargetBuilder()
					.id("rt")
					.sourceStepNumber(3)
					.position(100, 100)
					.dimensions(30, 60)
					.build(),
			),
		);

		expect(texts(scene.ops)).toEqual([
			expect.objectContaining({ text: "3", x: 115, y: 110 }),
		]);
		const stem = lines(scene.ops)[0];
		expect(stem).toMatchObject({ x1: 115, y1: 120, x2: 115, y2: 160 });
	});

	it("un renvoi sans numéro dessine un texte vide", () => {
		const scene = sceneOf((b) =>
			b.addStepReferralSource(
				new StepReferralSourceBuilder().id("rs").position(0, 0).build(),
			),
		);

		expect(texts(scene.ops).map((t) => t.text)).toEqual([""]);
	});

	describe.each([
		[
			"divergence ET",
			JunctionAndStartBuilder,
			"addJunctionAndStart",
			2,
			"start",
		],
		["convergence ET", JunctionAndEndBuilder, "addJunctionAndEnd", 2, "end"],
		["divergence OU", JunctionOrStartBuilder, "addJunctionOrStart", 1, "start"],
		["convergence OU", JunctionOrEndBuilder, "addJunctionOrEnd", 1, "end"],
	] as const)("%s", (_label, Builder, adder, nBars, side) => {
		const junction = new Builder()
			.id("j")
			.position(300, 100)
			.dimensions(200, 30)
			.branchesPositions(10, 190)
			.pivotPosition(60)
			.build();
		const scene = grafcetToScene(
			(
				(new GrafcetBuilder() as any)[adder](junction) as GrafcetBuilder
			).build(),
		);
		const all = lines(scene.ops);
		const horizontal = all.filter((l) => l.y1 === l.y2);
		const vertical = all.filter((l) => l.x1 === l.x2);

		it(`dessine ${nBars} barre(s) horizontale(s) de la première à la dernière branche`, () => {
			expect(horizontal).toHaveLength(nBars);
			for (const bar of horizontal) {
				expect(bar.x1).toBe(310);
				expect(bar.x2).toBe(490);
			}
			if (nBars === 2) {
				expect(Math.abs(horizontal[0].y1 - horizontal[1].y1)).toBe(4);
			}
		});

		it("dessine une antenne du pivot à x + pivotPosition et une par branche", () => {
			expect(vertical.map((l) => l.x1).sort((a, b) => a - b)).toEqual([
				310, 360, 490,
			]);
			const pivotAntenna = vertical.find((l) => l.x1 === 360)!;
			const barY = horizontal[0].y1 + (nBars === 2 ? 2 : 0);
			const pivotHandleY = side === "start" ? 100 : 130;
			const branchHandleY = side === "start" ? 130 : 100;
			expect([pivotAntenna.y1, pivotAntenna.y2]).toEqual([pivotHandleY, barY]);
			const branchAntenna = vertical.find((l) => l.x1 === 310)!;
			expect([branchAntenna.y1, branchAntenna.y2]).toEqual([
				branchHandleY,
				barY,
			]);
		});
	});
});

describe("grafcetToScene: fronts et modes d'action", () => {
	type TextOp = Extract<DrawOp, { op: "text" }>;
	type PolylineOp = Extract<DrawOp, { op: "polyline" }>;
	type LineOp = Extract<DrawOp, { op: "line" }>;

	const receptivityScene = (expression: string) =>
		grafcetToScene(
			new GrafcetBuilder()
				.addTransition(
					new TransitionBuilder()
						.id("t")
						.expression(expression)
						.position(100, 100)
						.build(),
				)
				.build(),
		);
	const texts = (ops: DrawOp[]) =>
		ops.filter((o): o is TextOp => o.op === "text");
	const arrowHeads = (ops: DrawOp[]) =>
		ops.filter((o): o is PolylineOp => o.op === "polyline");

	it("dessine les fronts en primitives, aucun texte ne contient de flèche", () => {
		const { ops } = receptivityScene("↑a ET ↓(b OU c)");

		expect(texts(ops).map((t) => t.text.trim())).toEqual(["a ET", "(b OU c)"]);
		const [rising, falling] = arrowHeads(ops);
		//La pointe est au-dessus de la base pour un front montant, en dessous sinon
		expect(rising.points[1][1]).toBeLessThan(rising.points[0][1]);
		expect(falling.points[1][1]).toBeGreaterThan(falling.points[0][1]);
	});

	it("décale chaque segment après le précédent", () => {
		const { ops } = receptivityScene("↑a ET ↓b");
		const [rising, falling] = arrowHeads(ops);
		const [first, second] = texts(ops);

		expect(first.x).toBeGreaterThan(rising.points[2][0]);
		expect(falling.points[0][0]).toBeGreaterThan(
			first.x + estimateTextWidth(first.text, first.fontSize) - 0.001,
		);
		expect(second.x).toBeGreaterThan(falling.points[2][0]);
	});

	it("compte les espaces qui suivent un symbole sans les écrire", () => {
		const spaced = texts(receptivityScene("↑ a").ops)[0];
		const tight = texts(receptivityScene("↑a").ops)[0];

		expect(spaced.text).toBe("a");
		expect(spaced.x - tight.x).toBeCloseTo(
			estimateTextWidth(" ", tight.fontSize),
		);
	});

	it("laisse une réceptivité sans front en un seul texte", () => {
		const { ops } = receptivityScene("a ET b");
		expect(texts(ops).map((t) => t.text)).toEqual(["a ET b"]);
		expect(arrowHeads(ops)).toHaveLength(0);
	});

	it("sérialise une réceptivité à fronts (snapshot)", () => {
		expect(sceneToSvg(receptivityScene("↑a ET ↓b"))).toMatchSnapshot();
	});

	const actionScene = (mode: ActionExecutionMode) =>
		grafcetToScene(
			new GrafcetBuilder()
				.addAction(
					new ActionBuilder()
						.id("a")
						.expression("moteur")
						.executionMode(mode)
						.position(100, 100)
						.build(),
				)
				.build(),
		);

	it("ne marque pas une action continue", () => {
		const { ops } = actionScene(ActionExecutionMode.CONTINUOUS);
		expect(texts(ops).map((t) => t.text)).toEqual(["moteur"]);
		expect(ops.filter((o) => o.op === "line")).toHaveLength(0);
		expect(arrowHeads(ops)).toHaveLength(0);
	});

	it.each([
		[ActionExecutionMode.RISING_EDGE, 85],
		[ActionExecutionMode.FALLING_EDGE, 100],
	])("dessine la flèche d'une action %s au-dessus du cadre", (mode, tipY) => {
		const { ops } = actionScene(mode);
		const stem = ops.find((o): o is LineOp => o.op === "line")!;

		expect(stem).toMatchObject({ x1: 115, y1: 85, x2: 115, y2: 100 });
		expect(arrowHeads(ops)[0].points[1]).toEqual([115, tipY]);
	});

	it.each([
		[ActionExecutionMode.SET, "S"],
		[ActionExecutionMode.RESET, "R"],
	])("écrit la lettre d'une action %s", (mode, letter) => {
		const { ops } = actionScene(mode);
		expect(texts(ops).map((t) => t.text)).toEqual(["moteur", letter]);
		expect(ops.filter((o) => o.op === "rect")).toHaveLength(2);
	});

	it.each(Object.values(ActionExecutionMode))(
		"sérialise une action %s (snapshot)",
		(mode) => {
			expect(sceneToSvg(actionScene(mode))).toMatchSnapshot();
		},
	);
});

describe("grafcetToScene — macro-steps", () => {
	const texts = (ops: DrawOp[]) =>
		ops.flatMap((o) => (o.op === "text" ? [o.text] : []));

	it("labels a macro-step with the number of its expansion", () => {
		const grafcet = buildMacroGrafcet({
			id: "main",
			macros: { m: "exp" },
			transitions: [],
		});

		const scene = grafcetToScene(grafcet, {
			macroNumber: (id) => (id === "exp" ? 5 : undefined),
		});

		expect(texts(scene.ops)).toEqual(["M5"]);
		expect(scene.ops.filter((o) => o.op === "line")).toHaveLength(2);
	});

	it("labels the entry and exit steps of an expansion after its macro", () => {
		const expansion = buildMacroGrafcet({
			id: "exp",
			macroNumber: 5,
			transitions: [],
		});

		expect(texts(grafcetToScene(expansion).ops)).toEqual(["E5", "S5"]);
	});

	it("writes what each referral designates", () => {
		const grafcet = new GrafcetBuilder()
			.id("g")
			.addStepReferralSource(
				new StepReferralSourceBuilder()
					.id("r")
					.targetStepNumber(3)
					.targetKind("macro")
					.build(),
			)
			.addStepReferralTarget(
				new StepReferralTargetBuilder()
					.id("t")
					.sourceStepNumber(4)
					.sourceKind("macro-exit")
					.build(),
			)
			.build();

		expect(texts(grafcetToScene(grafcet).ops).sort()).toEqual(["M3", "S4"]);
	});
});
