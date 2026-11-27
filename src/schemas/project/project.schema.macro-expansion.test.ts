import {
	createCoilElement,
	createContactElement,
} from "@/schemas/ladder/element.schema";
import buildMacroGrafcet from "@tests/utils/macro-grafcet";
import { ProjectFactory } from "@tests/utils/project-factory";

describe("Project.createMacroExpansion", () => {
	it("adds an expansion numbered after the macros of the project", () => {
		const project = ProjectFactory.createEmpty();

		const first = project.createMacroExpansion();
		const second = project.createMacroExpansion();

		expect([first.name, second.name]).toEqual(["Expansion_M1", "Expansion_M2"]);
		expect(first.getEntryStep()).toBeDefined();
		expect(first.getExitStep()).toBeDefined();
		expect(first.connections).toHaveLength(2);
	});

	it("suffixes the name when a program already has it", () => {
		const project = ProjectFactory.createEmpty();
		project.createGrafcet("Expansion_M1");

		expect(project.createMacroExpansion().name).toBe("Expansion_M1_1");
	});
});

describe("Project.setMacroExpansionNumber", () => {
	it("renames an expansion that still has its generated name", () => {
		const project = ProjectFactory.createEmpty();
		const expansion = project.createMacroExpansion();

		project.setMacroExpansionNumber(expansion.id, 7);

		expect([expansion.macroNumber, expansion.name]).toEqual([
			7,
			"Expansion_M7",
		]);
	});

	it("renames a name suffixed by a collision", () => {
		const project = ProjectFactory.createEmpty();
		project.createGrafcet("Expansion_M1");
		const expansion = project.createMacroExpansion();
		expect(expansion.name).toBe("Expansion_M1_1");

		project.setMacroExpansionNumber(expansion.id, 4);

		expect(expansion.name).toBe("Expansion_M4");
	});

	it("suffixes the new name when it is already taken", () => {
		const project = ProjectFactory.createEmpty();
		const expansion = project.createMacroExpansion();
		project.createGrafcet("Expansion_M7");

		project.setMacroExpansionNumber(expansion.id, 7);

		expect(expansion.name).toBe("Expansion_M7_1");
	});

	it("keeps a name edited by hand", () => {
		const project = ProjectFactory.createEmpty();
		const expansion = project.createMacroExpansion();
		expansion.name = "Convoyeur";

		project.setMacroExpansionNumber(expansion.id, 7);

		expect([expansion.macroNumber, expansion.name]).toEqual([7, "Convoyeur"]);
	});

	it("keeps the name when the number is cleared or was empty", () => {
		const project = ProjectFactory.createEmpty();
		const expansion = project.createMacroExpansion();

		project.setMacroExpansionNumber(expansion.id, "");
		expect(expansion.name).toBe("Expansion_M1");

		project.setMacroExpansionNumber(expansion.id, 3);
		expect(expansion.name).toBe("Expansion_M1");
	});

	it("ignores a standard grafcet", () => {
		const project = ProjectFactory.createEmpty();
		const grafcet = project.createGrafcet("Expansion_M1");

		project.setMacroExpansionNumber(grafcet.id, 5);

		expect([grafcet.macroNumber, grafcet.name]).toEqual(["", "Expansion_M1"]);
	});
});

describe("Project.followStepNumberChanges", () => {
	it("rewrites every program but the excepted one", () => {
		const project = ProjectFactory.createEmpty();
		const a = buildMacroGrafcet({
			id: "a",
			transitions: [["0", "X5", "0"]],
		});
		const b = buildMacroGrafcet({
			id: "b",
			transitions: [["10", "X5 OU X50", "10"]],
		});
		project.addProgram(a);
		project.addProgram(b);

		project.followStepNumberChanges([{ kind: "step", from: 5, to: 7 }], "a");

		expect(a.transitions["a-t0"].data.expression).toBe("X5");
		expect(b.transitions["b-t0"].data.expression).toBe("X7 OU X50");
	});

	it("does nothing without changes", () => {
		const project = ProjectFactory.createEmpty();
		const a = buildMacroGrafcet({ id: "a", transitions: [["0", "X5", "0"]] });
		project.addProgram(a);

		project.followStepNumberChanges([]);

		expect(a.transitions["a-t0"].data.expression).toBe("X5");
	});

	it("rewrites the contacts and coils of a ladder", () => {
		const project = ProjectFactory.createEmpty();
		const ladder = project.createLadder("L");
		const contact = createContactElement("X5", "NO", 0, 0);
		const coil = createCoilElement("XM5", "normal", 0, 2);
		ladder.addElements(ladder.sections[0].id, [contact, coil]);

		project.followStepNumberChanges([
			{ kind: "step", from: 5, to: 7 },
			{ kind: "macro", from: 5, to: 7 },
		]);

		expect([contact.data.variable, coil.data.variable]).toEqual(["X7", "XM7"]);
	});
});
