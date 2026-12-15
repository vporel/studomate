/**
 * @jest-environment jsdom
 */
import { Dialect } from "@/expression-language/dialect.enum";
import GrafcetBuilder from "@/schemas/grafcet/builders/grafcet.builder";
import TransitionBuilder from "@/schemas/grafcet/builders/transition.builder";
import {
	createCoilElement,
	createContactElement,
} from "@/schemas/ladder/element.schema";
import Ladder from "@/schemas/ladder/ladder.schema";
import Section from "@/schemas/ladder/section.schema";
import Project from "@/schemas/project/project.schema";
import Variable from "@/schemas/variable/variable.schema";
import { selectorImplementation } from "@tests/utils/store-mocks";
import { renderWithI18n } from "@tests/utils/i18n";
import { fireEvent, screen } from "@testing-library/react";
import { useProjectStore } from "../ProjectContext";
import CrossReferenceResult from "./CrossReferenceResult";

jest.mock("../ProjectContext");
jest.mock("@/ui/i18n/LocaleProvider", () => ({
	useLocaleContext: () => ({ locale: "fr" }),
}));

const goto = jest.fn();
jest.mock("../useGotoProgram", () => ({
	__esModule: true,
	default: () => goto,
}));

function buildProject(): Project {
	const project = new Project("p", "P", "");
	project.addProgram(
		new Ladder("lad1", "Ladder 1", [
			new Section("s1", "Marche", "", [
				createContactElement("Dcy", "NO", 0, 0),
				createCoilElement("Moteur", "normal", 0, 2),
			]),
		]),
	);
	project.addProgram(
		new GrafcetBuilder()
			.id("g1")
			.name("Cycle")
			.addTransition(
				new TransitionBuilder().id("t1").expression("Moteur").build(),
			)
			.build(),
	);
	return project;
}

/**
 * Le filtre vit dans le store : on le simule ici avec une variable locale que
 * `setCrossReferenceFilter` met à jour, en re-rendant le composant.
 */
function setup(initialFilter = "", project = buildProject(), exact = false) {
	let filter = initialFilter;
	const setCrossReferenceFilter = jest.fn((value: string) => {
		filter = value;
		exact = false;
		apply();
		view.rerender(<CrossReferenceResult />);
	});
	const apply = () =>
		(useProjectStore as unknown as jest.Mock).mockImplementation(
			selectorImplementation({
				crossReferenceFilter: filter,
				crossReferenceFilterExact: exact,
				setCrossReferenceFilter,
				project,
				pagesManager: { openPage: jest.fn() },
			}),
		);
	apply();
	const view = renderWithI18n(<CrossReferenceResult />);
	return { view, setCrossReferenceFilter };
}

describe("CrossReferenceResult", () => {
	beforeEach(() => {
		goto.mockClear();
	});

	it("liste les variables avec leurs groupes lecteurs / écrivains", () => {
		setup();
		expect(screen.getByText("Dcy")).toBeInTheDocument();
		expect(screen.getByText("Moteur")).toBeInTheDocument();
		expect(screen.getByText(/réseau 1 « Marche ».*bobine/)).toBeInTheDocument();
		expect(
			screen.getByText(/Cycle · réceptivité de transition/),
		).toBeInTheDocument();
	});

	it("navigue vers l'élément au clic sur un emplacement", () => {
		setup();
		fireEvent.click(screen.getByText(/Cycle · réceptivité de transition/));
		expect(goto).toHaveBeenCalledWith("g1", "grafcet", "t1");
	});

	it("filtre les variables sur la saisie et propage au store", () => {
		const { setCrossReferenceFilter } = setup();
		fireEvent.change(screen.getByPlaceholderText("Filtrer les variables…"), {
			target: { value: "dcy" },
		});
		expect(setCrossReferenceFilter).toHaveBeenCalledWith("dcy");
		expect(screen.getByText("Dcy")).toBeInTheDocument();
		expect(screen.queryByText("Moteur")).not.toBeInTheDocument();
	});

	it("en filtre exact, ne garde que la variable portant exactement ce nom", () => {
		const project = buildProject();
		project.addProgram(
			new Ladder("lad2", "Ladder 2", [
				new Section("s2", "Autre", "", [
					createContactElement("Moteur2", "NO", 0, 0),
				]),
			]),
		);

		setup("Moteur", project, true);
		expect(screen.getByText("Moteur")).toBeInTheDocument();
		expect(screen.queryByText("Moteur2")).not.toBeInTheDocument();
	});

	it("taper dans le champ repasse en filtre par sous-chaîne", () => {
		const project = buildProject();
		project.addProgram(
			new Ladder("lad2", "Ladder 2", [
				new Section("s2", "Autre", "", [
					createContactElement("Moteur2", "NO", 0, 0),
				]),
			]),
		);

		setup("Moteur", project, true);
		fireEvent.change(screen.getByRole("textbox"), {
			target: { value: "Moteu" },
		});

		expect(screen.getByText("Moteur2")).toBeInTheDocument();
	});

	it("préremplit le champ avec le filtre persisté du store", () => {
		setup("Moteur");
		expect(screen.getByDisplayValue("Moteur")).toBeInTheDocument();
		expect(screen.queryByText("Dcy")).not.toBeInTheDocument();
	});

	it("distingue une variable existante sans référence d'un filtre qui ne correspond à rien", () => {
		const project = buildProject();
		project.variables.push(
			new Variable({
				id: "v1",
				mnemonic: "ma_var2",
				zone: "memory",
				type: "BOOL",
				dialect: Dialect.FR,
			}),
		);

		setup("ma_var2", project);
		expect(
			screen.getByText("« ma_var2 » n'est ni lue ni écrite dans ce projet."),
		).toBeInTheDocument();

		setup("zzz_inexistante", project);
		expect(
			screen.getByText("Aucune variable ne correspond au filtre."),
		).toBeInTheDocument();
	});
});
