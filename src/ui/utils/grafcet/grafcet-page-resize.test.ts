import ConnectionBuilder from "@/schemas/grafcet/builders/connection.builder";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import StepBuilder from "@/schemas/grafcet/builders/step.builder";
import {
	GRAFCET_DEFAULT_PAGE_SIZE,
	GRAFCET_MAX_PAGE_SIZE,
} from "@/schemas/grafcet/grafcet.schema";
import {
	getDefaultPageReset,
	getGrafcetContentBounds,
	resizeGrafcetPage,
	resizeGrafcetPageTo,
} from "./grafcet-page-resize";

const { width: A4_WIDTH, height: A4_HEIGHT } = GRAFCET_DEFAULT_PAGE_SIZE;

function grafcetWithStep(x: number, y: number, pageSize?: [number, number]) {
	const grafcet = new GrafcetBuilder()
		.addStep(new StepBuilder().id("s1").number(1).position(x, y).build())
		.build();
	if (pageSize)
		grafcet.setPageSize({ width: pageSize[0], height: pageSize[1] });
	return grafcet;
}

describe("getGrafcetContentBounds", () => {
	it("vaut null pour un grafcet vide", () => {
		expect(getGrafcetContentBounds(new GrafcetBuilder().build())).toBeNull();
	});

	it("inclut les coudes des liaisons, au-delà des éléments", () => {
		const grafcet = grafcetWithStep(300, 300);
		grafcet.steps.s2 = new StepBuilder().id("s2").position(300, 500).build();
		grafcet.connections = [
			new ConnectionBuilder()
				.id("c1")
				.source("step", "s1", "source:successor")
				.target("step", "s2", "target:predecessor")
				.build(),
		];
		grafcet.connections[0].data = { points: [[40, 400]] };

		expect(getGrafcetContentBounds(grafcet)!.minX).toBe(40);
	});

	it.each([
		["presque à la même hauteur", 132],
		["nettement plus haute", 20],
	])(
		"inclut la boucle de retour d'une liaison sans coude, cible %s",
		(_, targetY) => {
			const grafcet = grafcetWithStep(40, 100);
			grafcet.steps.s2 = new StepBuilder()
				.id("s2")
				.position(300, targetY)
				.build();
			grafcet.connections = [
				new ConnectionBuilder()
					.id("c1")
					.source("step", "s1", "source:successor")
					.target("step", "s2", "target:predecessor")
					.build(),
			];

			//The loop passes 40 px left of the middle of the source step
			expect(getGrafcetContentBounds(grafcet)!.minX).toBe(20);
		},
	);
});

describe("resizeGrafcetPage", () => {
	it("agrandit par la droite et le bas sans déplacer le contenu", () => {
		const resize = resizeGrafcetPage(grafcetWithStep(100, 100), "se", {
			x: 203,
			y: 98,
		});

		expect(resize).toEqual({
			size: { width: A4_WIDTH + 200, height: A4_HEIGHT + 100 },
			offset: { x: 0, y: 0 },
		});
	});

	it("agrandit par la gauche et le haut en décalant le contenu d'autant", () => {
		const resize = resizeGrafcetPage(grafcetWithStep(100, 100), "nw", {
			x: -200,
			y: -100,
		});

		expect(resize).toEqual({
			size: { width: A4_WIDTH + 200, height: A4_HEIGHT + 100 },
			offset: { x: 200, y: 100 },
		});
	});

	it("ignore le mouvement sur l'axe que la poignée ne porte pas", () => {
		const resize = resizeGrafcetPage(grafcetWithStep(100, 100), "e", {
			x: 50,
			y: 300,
		});

		expect(resize.size).toEqual({ width: A4_WIDTH + 50, height: A4_HEIGHT });
	});

	it("stops growing at the largest whole-cell size under the maximum", () => {
		const resize = resizeGrafcetPage(grafcetWithStep(100, 100), "se", {
			x: 100000,
			y: 100000,
		});

		expect(resize).toEqual({
			size: { width: A4_WIDTH + 790, height: A4_HEIGHT + 1120 },
			offset: { x: 0, y: 0 },
		});
		expect(resize.size.width).toBeLessThanOrEqual(GRAFCET_MAX_PAGE_SIZE.width);
		expect(resize.size.height).toBeLessThanOrEqual(
			GRAFCET_MAX_PAGE_SIZE.height,
		);
	});

	it("moves the content by the capped growth when growing past the maximum by the left and top", () => {
		const resize = resizeGrafcetPage(grafcetWithStep(100, 100), "nw", {
			x: -100000,
			y: -100000,
		});

		expect(resize).toEqual({
			size: { width: A4_WIDTH + 790, height: A4_HEIGHT + 1120 },
			offset: { x: 790, y: 1120 },
		});
	});

	it("leaves a page at the maximum unchanged when dragged further out", () => {
		const grafcet = grafcetWithStep(100, 100, [
			GRAFCET_MAX_PAGE_SIZE.width,
			GRAFCET_MAX_PAGE_SIZE.height,
		]);

		expect(resizeGrafcetPage(grafcet, "nw", { x: -50, y: -50 })).toEqual({
			size: GRAFCET_MAX_PAGE_SIZE,
			offset: { x: 0, y: 0 },
		});
	});

	it("limits the shrink with the bounds it is given rather than the current content", () => {
		const grafcet = grafcetWithStep(100, 100, [1194, A4_HEIGHT]);

		const { size } = resizeGrafcetPage(
			grafcet,
			"e",
			{ x: -400, y: 0 },
			{
				minX: 100,
				minY: 100,
				maxX: 1000,
				maxY: 140,
			},
		);

		expect(size.width).toBe(1194 - 190);
	});

	it("ne descend pas sous le format A4", () => {
		const grafcet = grafcetWithStep(300, 300, [A4_WIDTH + 100, A4_HEIGHT]);

		const resize = resizeGrafcetPage(grafcet, "se", { x: -500, y: -500 });

		expect(resize.size).toEqual(GRAFCET_DEFAULT_PAGE_SIZE);
	});

	it("s'arrête au contenu en réduisant par la droite", () => {
		const grafcet = grafcetWithStep(900, 100, [1194, A4_HEIGHT]);
		const { maxX } = getGrafcetContentBounds(grafcet)!;

		const { size } = resizeGrafcetPage(grafcet, "e", { x: -400, y: 0 });

		expect(size.width).toBeGreaterThanOrEqual(maxX + 2);
		expect(size.width).toBeLessThan(maxX + 12);
	});

	it("s'arrête au contenu en réduisant par la gauche, et le fait remonter", () => {
		const grafcet = grafcetWithStep(130, 100, [1194, A4_HEIGHT]);

		const resize = resizeGrafcetPage(grafcet, "w", { x: 400, y: 0 });

		expect(resize).toEqual({
			size: { width: 1064, height: A4_HEIGHT },
			offset: { x: -130, y: 0 },
		});
	});
});

describe("resizeGrafcetPageTo", () => {
	it("keeps a size off the grid, without moving the content", () => {
		expect(
			resizeGrafcetPageTo(grafcetWithStep(100, 100), {
				width: 1000,
				height: 1201,
			}),
		).toEqual({
			size: { width: 1000, height: 1201 },
			offset: { x: 0, y: 0 },
		});
	});

	it("keeps the size between the default and the maximum", () => {
		const grafcet = grafcetWithStep(100, 100);

		expect(
			resizeGrafcetPageTo(grafcet, { width: 100, height: 100000 }).size,
		).toEqual({ width: A4_WIDTH, height: GRAFCET_MAX_PAGE_SIZE.height });
	});

	it("never cuts into the content", () => {
		const grafcet = grafcetWithStep(900, 1300, [1400, 1600]);
		const { maxX, maxY } = getGrafcetContentBounds(grafcet)!;

		expect(
			resizeGrafcetPageTo(grafcet, { width: A4_WIDTH, height: A4_HEIGHT }).size,
		).toEqual({ width: maxX + 2, height: maxY + 2 });
	});

	it("resizes an empty grafcet freely within the limits", () => {
		expect(
			resizeGrafcetPageTo(new GrafcetBuilder().build(), {
				width: 1234,
				height: A4_HEIGHT,
			}).size,
		).toEqual({ width: 1234, height: A4_HEIGHT });
	});
});

describe("getDefaultPageReset", () => {
	it("n'a rien à faire sur une page redimensionnée puis revenue au format A4", () => {
		const grafcet = grafcetWithStep(100, 100, [A4_WIDTH, A4_HEIGHT]);

		expect(getDefaultPageReset(grafcet)).toBeNull();
	});

	it("n'a rien à faire sur une page déjà au format A4", () => {
		expect(getDefaultPageReset(grafcetWithStep(100, 100))).toBeNull();
	});

	it("garde le contenu en place quand il tient déjà dans la page A4", () => {
		const grafcet = grafcetWithStep(100, 100, [1200, 1600]);

		expect(getDefaultPageReset(grafcet)).toEqual({
			size: GRAFCET_DEFAULT_PAGE_SIZE,
			offset: { x: 0, y: 0 },
		});
	});

	it("ramène le contenu dans la page quand il dépasse", () => {
		const grafcet = grafcetWithStep(900, 100, [1200, A4_HEIGHT]);
		const { maxX } = getGrafcetContentBounds(grafcet)!;

		const { offset } = getDefaultPageReset(grafcet)!;

		expect(offset.x).toBeLessThan(0);
		expect(maxX + offset.x).toBeLessThanOrEqual(A4_WIDTH - 2);
	});

	it("est impossible quand le contenu est plus large qu'une page A4", () => {
		const grafcet = grafcetWithStep(10, 100, [1200, A4_HEIGHT]);
		grafcet.steps.s2 = new StepBuilder().id("s2").position(1000, 100).build();

		expect(getDefaultPageReset(grafcet)).toBeNull();
	});
});
