import type { CrossReference } from "@/project-analyser/cross-reference/cross-reference.types";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import HmiPage from "@/schemas/hmi/hmi-page.schema";
import Ladder from "@/schemas/ladder/ladder.schema";
import Project from "@/schemas/project/project.schema";
import CrossReferenceMapper from "./cross-reference.mapper";

function project(): Project {
	const p = new Project("p1", "P", "");
	p.addProgram(new GrafcetBuilder().id("g1").name("Cycle principal").build());
	p.addProgram(new Ladder("lad1", "Sécurités", []));
	p.updateHmiPage(new HmiPage("hmi1", "Vue conduite"));
	return p;
}

const crossRefs: CrossReference[] = [
	{
		variableName: "Moteur",
		references: [
			{
				access: "write",
				programId: "lad1",
				programType: "ladder",
				locationId: "coil-1",
				locationKind: "ladder-coil",
				locationParams: { sectionNumber: 3, sectionTitle: "Marche", gridRow: 1 },
			},
			{
				access: "read",
				programId: "g1",
				programType: "grafcet",
				locationId: "t1",
				locationKind: "grafcet-transition",
				locationParams: {},
			},
		],
	},
];

describe("CrossReferenceMapper", () => {
	it("sépare lecteurs et écrivains et résout le nom du programme", () => {
		const [row] = CrossReferenceMapper.analyserToApp(
			crossRefs,
			project(),
			"fr",
		);
		expect(row.variableName).toBe("Moteur");
		expect(row.writers).toHaveLength(1);
		expect(row.readers).toHaveLength(1);
		expect(row.writers[0]).toMatchObject({
			programId: "lad1",
			programType: "ladder",
			locationId: "coil-1",
		});
		expect(row.writers[0].label).toContain("Sécurités");
		expect(row.writers[0].label).toContain("Marche");
		expect(row.readers[0].label).toContain("Cycle principal");
	});

	it("place le numéro du réseau avant son titre, ou seul si le titre est vide", () => {
		const withParams = (sectionTitle: string): CrossReference[] => [
			{
				variableName: "Moteur",
				references: [
					{
						...crossRefs[0].references[0],
						locationParams: { sectionNumber: 3, sectionTitle, gridRow: 1 },
					},
				],
			},
		];
		const label = (title: string, locale: "fr" | "en" | "es") =>
			CrossReferenceMapper.analyserToApp(withParams(title), project(), locale)[0]
				.writers[0].label;
		expect(label("Marche", "fr")).toContain("réseau 3 « Marche » · ligne 1");
		expect(label("", "fr")).toContain("réseau 3 · ligne 1");
		expect(label("Run", "en")).toContain('network 3 "Run" · row 1');
		expect(label("", "es")).toContain("red 3 · fila 1");
	});

	it("localise le libellé en anglais", () => {
		const [row] = CrossReferenceMapper.analyserToApp(
			crossRefs,
			project(),
			"en",
		);
		expect(row.writers[0].label).toContain("coil");
		expect(row.readers[0].label).toContain("transition receptivity");
	});

	it("compose le libellé d'une pinoche de bloc à partir du nom ou du type", () => {
		const [row] = CrossReferenceMapper.analyserToApp(
			[
				{
					variableName: "Consigne",
					references: [
						{
							access: "read",
							programId: "lad1",
							programType: "ladder",
							locationId: "blk-1",
							locationKind: "ladder-block-pin",
							locationParams: {
								sectionNumber: 1,
								sectionTitle: "Tempo",
								blockType: "timer",
								blockName: "Tempo1",
								port: "PT",
							},
						},
					],
				},
			],
			project(),
			"fr",
		);
		expect(row.readers[0].label).toContain("Tempo1");
		expect(row.readers[0].label).toContain("PT");
	});

	it("résout le nom de page et le type de widget pour une référence HMI", () => {
		const [row] = CrossReferenceMapper.analyserToApp(
			[
				{
					variableName: "Marche",
					references: [
						{
							access: "write",
							programId: "hmi1",
							programType: "hmi",
							locationId: "w1",
							locationKind: "hmi-widget-binding",
							locationParams: {
								widgetName: "BP_1",
								widgetType: "push-button",
							},
						},
					],
				},
			],
			project(),
			"fr",
		);
		expect(row.writers[0].label).toContain("Vue conduite");
		expect(row.writers[0].label).toContain("BP_1");
		expect(row.writers[0].label).toContain("bouton");
		expect(row.writers[0]).toMatchObject({
			programType: "hmi",
			locationId: "w1",
		});
	});

	it("remplace un numéro d'étape manquant par un marqueur", () => {
		const [row] = CrossReferenceMapper.analyserToApp(
			[
				{
					variableName: "Moteur",
					references: [
						{
							access: "write",
							programId: "g1",
							programType: "grafcet",
							locationId: "a1",
							locationKind: "grafcet-action-boolean",
							locationParams: {},
						},
					],
				},
			],
			project(),
			"fr",
		);
		expect(row.writers[0].label).toContain("?");
	});

	it("résout le nom de la scène 3D et le libellé du point pour une référence de scène", () => {
		const sceneRefs: CrossReference[] = [
			{
				variableName: "cpt_psce_c",
				references: [
					{
						access: "write",
						programId: "carton-sorting@1",
						programType: "scene3d",
						locationId: "cartonAtStation",
						locationKind: "scene3d-point",
						locationParams: {},
					},
				],
			},
		];
		const [fr] = CrossReferenceMapper.analyserToApp(sceneRefs, project(), "fr");
		expect(fr.writers[0].label).toBe(
			"Tri de caisses · point « Caisse présente au poste »",
		);
		const [en] = CrossReferenceMapper.analyserToApp(sceneRefs, project(), "en");
		expect(en.writers[0].label).toBe(
			'Carton sorting · point "Carton at the station"',
		);
		expect(fr.writers[0]).toMatchObject({
			programType: "scene3d",
			programId: "carton-sorting@1",
			locationId: "cartonAtStation",
		});
	});
});
