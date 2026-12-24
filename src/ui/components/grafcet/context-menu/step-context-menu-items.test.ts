import { identityT } from "@tests/utils/i18n";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import StepBuilder from "@/schemas/grafcet/builders/step.builder";
import stepContextMenuItems from "./step-context-menu-items";

function itemsFor(
	grafcet: Grafcet,
	inSimulation: boolean,
	{
		initial = false,
		updateNodeData = jest.fn(),
		canEdit = true,
		openCrossReferences = null,
	}: {
		initial?: boolean;
		updateNodeData?: jest.Mock;
		canEdit?: boolean;
		openCrossReferences?: jest.Mock | null;
	} = {},
) {
	const step = { id: "step-1", data: { number: 0, initial } } as any;
	return stepContextMenuItems(step, identityT, {
		inSimulation,
		canEdit,
		openCrossReferences,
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

	describe("cross-references", () => {
		function grafcetWithStep(number: number | "") {
			const grafcet = new Grafcet("g1", "G");
			grafcet.steps["step-1"] = new StepBuilder()
				.id("step-1")
				.number(number)
				.build();
			return grafcet;
		}
		const crossReferenceItem = (groups: ReturnType<typeof itemsFor>) =>
			groups.flat().find((item) => item.label === "crossReferences");

		it("opens the panel on the step variable, matched exactly", () => {
			const open = jest.fn();
			const groups = itemsFor(grafcetWithStep(3), false, {
				openCrossReferences: open,
			});

			crossReferenceItem(groups)!.onClick!();

			expect(open).toHaveBeenCalledWith("X3", true);
		});

		it("comes in its own group after the design items", () => {
			const groups = itemsFor(grafcetWithStep(3), false, {
				openCrossReferences: jest.fn(),
			});

			expect(groups).toHaveLength(2);
			expect(groups[1].map((item) => ("label" in item ? item.label : null))).toEqual([
				"crossReferences",
			]);
		});

		it("comes in its own group after the forcing items in simulation", () => {
			const groups = itemsFor(grafcetWithStep(3), true, {
				canEdit: false,
				openCrossReferences: jest.fn(),
			});

			expect(groups).toHaveLength(2);
			expect(labelsOf([groups[0]])).toEqual([
				"forceActive",
				"forceInactive",
				"releaseForce",
			]);
			expect(labelsOf([groups[1]])).toEqual(["crossReferences"]);
		});

		it("is the only item in simulation for a grafcet excluded from execution", () => {
			const grafcet = grafcetWithStep(3);
			grafcet.excludedFromExecution = true;

			expect(
				labelsOf(
					itemsFor(grafcet, true, { canEdit: false, openCrossReferences: jest.fn() }),
				),
			).toEqual(["crossReferences"]);
		});

		it("is the only item when the project cannot be edited, outside simulation", () => {
			expect(
				labelsOf(
					itemsFor(grafcetWithStep(3), false, {
						canEdit: false,
						openCrossReferences: jest.fn(),
					}),
				),
			).toEqual(["crossReferences"]);
		});

		it("is disabled while the step has no valid number", () => {
			const item = crossReferenceItem(
				itemsFor(grafcetWithStep(""), false, { openCrossReferences: jest.fn() }),
			);

			expect(item).toMatchObject({ disabled: true });
		});

		it("is absent when the project cannot show cross-references", () => {
			expect(
				labelsOf(itemsFor(grafcetWithStep(3), false)),
			).not.toContain("crossReferences");
		});
	});
});
