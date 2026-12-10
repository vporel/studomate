import Project from "@/schemas/project/project.schema";
import adoptRewrittenPrograms, {
	clearRewrittenProgramsCommandsStacks,
	syncMountedPrograms,
} from "./rewritten-programs";

function makeState() {
	const manager = () => ({
		syncMountedStoresFromProject: jest.fn(),
		clearCommandsStacksOf: jest.fn(),
	});
	const state = {
		grafcetsManager: manager(),
		laddersManager: manager(),
		hmiManager: manager(),
	};
	return {
		...state,
		state: state as unknown as Parameters<typeof syncMountedPrograms>[0],
	};
}

function makeProject() {
	const project = new Project("p1", "Projet", "auteur");
	const grafcets = [project.createGrafcet("G1"), project.createGrafcet("G2")];
	const ladders = [project.createLadder("L1"), project.createLadder("L2")];
	const pages = [project.createHmiPage("P1"), project.createHmiPage("P2")];
	return { project, grafcets, ladders, pages };
}

describe("syncMountedPrograms", () => {
	it("synchronizes the grafcet, ladder and HMI editors", () => {
		const { state, grafcetsManager, laddersManager, hmiManager } = makeState();

		syncMountedPrograms(state);

		for (const manager of [grafcetsManager, laddersManager, hmiManager]) {
			expect(manager.syncMountedStoresFromProject).toHaveBeenCalledTimes(1);
			expect(manager.clearCommandsStacksOf).not.toHaveBeenCalled();
		}
	});
});

describe("clearRewrittenProgramsCommandsStacks", () => {
	it("keeps every history when the content is identical, even in new instances", () => {
		const { project } = makeProject();
		const { state, grafcetsManager, laddersManager, hmiManager } = makeState();

		clearRewrittenProgramsCommandsStacks(state, project.copy(), project);

		for (const manager of [grafcetsManager, laddersManager, hmiManager]) {
			expect(manager.clearCommandsStacksOf).toHaveBeenCalledWith([]);
		}
	});

	it("drops only the histories of the programs and pages whose content differs", () => {
		const { project, grafcets, ladders, pages } = makeProject();
		const next = project.copy();
		next.getGrafcet(grafcets[1].id)!.name = "G2 bis";
		next.getLadder(ladders[0].id)!.name = "L1 bis";
		next.getHmiPage(pages[1].id)!.name = "P2 bis";
		const { state, grafcetsManager, laddersManager, hmiManager } = makeState();

		clearRewrittenProgramsCommandsStacks(state, next, project);

		expect(grafcetsManager.clearCommandsStacksOf).toHaveBeenCalledWith([
			grafcets[1].id,
		]);
		expect(laddersManager.clearCommandsStacksOf).toHaveBeenCalledWith([
			ladders[0].id,
		]);
		expect(hmiManager.clearCommandsStacksOf).toHaveBeenCalledWith([
			pages[1].id,
		]);
	});

	it("counts a program or a page absent from the previous project as rewritten", () => {
		const { project } = makeProject();
		const next = project.copy();
		const grafcet = next.createGrafcet("G3");
		const ladder = next.createLadder("L3");
		const page = next.createHmiPage("P3");
		const { state, grafcetsManager, laddersManager, hmiManager } = makeState();

		clearRewrittenProgramsCommandsStacks(state, next, project);

		expect(grafcetsManager.clearCommandsStacksOf).toHaveBeenCalledWith([
			grafcet.id,
		]);
		expect(laddersManager.clearCommandsStacksOf).toHaveBeenCalledWith([
			ladder.id,
		]);
		expect(hmiManager.clearCommandsStacksOf).toHaveBeenCalledWith([page.id]);
	});
});

describe("adoptRewrittenPrograms", () => {
	it("synchronizes the editors and drops the stale histories", () => {
		const { project, grafcets } = makeProject();
		const next = project.copy();
		next.getGrafcet(grafcets[0].id)!.name = "G1 bis";
		const { state, grafcetsManager, laddersManager, hmiManager } = makeState();

		adoptRewrittenPrograms(state, next, project);

		for (const manager of [grafcetsManager, laddersManager, hmiManager]) {
			expect(manager.syncMountedStoresFromProject).toHaveBeenCalledTimes(1);
		}
		expect(grafcetsManager.clearCommandsStacksOf).toHaveBeenCalledWith([
			grafcets[0].id,
		]);
	});
});
