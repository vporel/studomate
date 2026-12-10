import { identityT } from "@tests/utils/i18n";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import stepContextMenuItems from "./step-context-menu-items";

function itemsFor(
	grafcet: Grafcet,
	inSimulation: boolean,
	{ initial = false, updateNodeData = jest.fn() } = {},
) {
	const step = { id: "step-1", data: { number: 0, initial } } as any;
	return stepContextMenuItems(step, identityT, {
		inSimulation,
		grafcet,
		workflowManager: { updateNodeData } as any,
		stepVariableId: "g1-step-1",
		simulationManager: {} as any,
		forcedVariables: {},
		programs: {},
	});
}

function labelsOf(groups: ReturnType<typeof itemsFor>): unknown[] {
	return groups.flat().map((item) => ("label" in item ? item.label : null));
}

describe("stepContextMenuItems", () => {
	it("offers step forcing in simulation", () => {
		expect(labelsOf(itemsFor(new Grafcet("g1", "G"), true))).toEqual([
			"forceActive",
			"forceInactive",
			"releaseForce",
		]);
	});

	it("offers no forcing in simulation for a grafcet excluded from execution", () => {
		const grafcet = new Grafcet("g1", "G");
		grafcet.excludedFromExecution = true;

		expect(itemsFor(grafcet, true)).toEqual([]);
	});

	it("keeps the design items for a grafcet excluded from execution", () => {
		const grafcet = new Grafcet("g1", "G");
		grafcet.excludedFromExecution = true;

		expect(labelsOf(itemsFor(grafcet, false))).toEqual([
			"initialStep",
			"addAction",
			"addTransition",
		]);
	});

	it.each([true, false])(
		"checks the initial entry from the step data (%s) and toggles it",
		(initial) => {
			const updateNodeData = jest.fn();
			const item = itemsFor(new Grafcet("g1", "G"), false, {
				initial,
				updateNodeData,
			})[0][0] as { checked: boolean; onClick: () => void };

			expect(item.checked).toBe(initial);
			item.onClick();
			expect(updateNodeData).toHaveBeenCalledWith("step-1", {
				initial: !initial,
			});
		},
	);
});
