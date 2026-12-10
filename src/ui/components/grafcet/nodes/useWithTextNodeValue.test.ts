/**
 * @jest-environment jsdom
 */
import { Dialect } from "@/expression-language/dialect.enum";
import GrafcetElementAnalyserFactory from "@/project-analyser/analysers/grafcet/element-analyser.factory";
import useCanEditActivePage from "@/ui/components/projects/useCanEditActivePage";
import { act, renderHook } from "@testing-library/react";
import { selectorImplementation } from "@tests/utils/store-mocks";
import { useGrafcetContext, useGrafcetStore } from "../context/GrafcetContext";
import { STEP_NUMBER_CODEC } from "./step-number-text";
import useWithTextNodeValue, {
	type TextNodeValueCodec,
} from "./useWithTextNodeValue";

jest.mock("../context/GrafcetContext");
jest.mock("@/ui/components/projects/useCanEditActivePage");

type StepElement = {
	id: string;
	data: Record<string, unknown>;
	copy(): StepElement;
	updateData(patch: Record<string, unknown>): void;
};

function makeStepElement(data: Record<string, unknown>): StepElement {
	return {
		id: "node-1",
		data: { ...data },
		copy(): StepElement {
			return makeStepElement(this.data);
		},
		updateData(patch: Record<string, unknown>) {
			Object.assign(this.data, patch);
		},
	};
}

describe("useWithTextNodeValue", () => {
	const updateNodeData = jest.fn();
	const workflowManager = { updateNodeData };

	function setup(
		nodeData: Record<string, unknown>,
		valueProperty = "number",
		codec: TextNodeValueCodec | null = STEP_NUMBER_CODEC,
		dialect = Dialect.FR,
		excludedFromExecution = false,
	) {
		const element = makeStepElement(nodeData);
		const grafcet = {
			excludedFromExecution,
			getElementById: jest.fn(() => element),
		};
		const store = {
			getState: jest.fn(() => ({ grafcet, getDialect: () => dialect })),
		};
		(useGrafcetContext as jest.Mock).mockReturnValue({ store });
		(useGrafcetStore as jest.Mock).mockImplementation(
			selectorImplementation({ workflowManager }),
		);
		return renderHook(() =>
			useWithTextNodeValue(
				"node-1",
				"step",
				nodeData,
				valueProperty,
				codec ?? undefined,
			),
		);
	}

	beforeEach(() => (useCanEditActivePage as jest.Mock).mockReturnValue(true));
	afterEach(() => jest.clearAllMocks());

	describe("when the project cannot be edited", () => {
		beforeEach(() =>
			(useCanEditActivePage as jest.Mock).mockReturnValue(false),
		);

		it("does not enter the editing mode", () => {
			const { result } = setup({ number: 3 });

			act(() => result.current[3](true));

			expect(result.current[2]).toBe(false);
		});

		it("does not enter the editing mode through an updater function", () => {
			const { result } = setup({ number: 3 });

			act(() => result.current[3]((editing) => !editing));

			expect(result.current[2]).toBe(false);
		});
	});

	it("enters and leaves the editing mode when the project can be edited", () => {
		const { result } = setup({ number: 3 });

		act(() => result.current[3](true));
		expect(result.current[2]).toBe(true);

		act(() => result.current[3](false));
		expect(result.current[2]).toBe(false);
	});

	it("initializes the value from the node data", () => {
		const { result } = setup({ number: 3 });
		const [value] = result.current;
		expect(value).toBe("3");
	});

	it("updates the value and clears the error for valid input", () => {
		const { result } = setup({ number: 3 });

		act(() => result.current[1]("5"));

		const [value, , , , , error] = result.current;
		expect(value).toBe("5");
		expect(error).toBe(false);
	});

	it("reports an error when the value fails isolated validation", () => {
		//Without a codec, a non-integer string reaches the analyser as-is
		const { result } = setup({ number: 3 }, "number", null);

		act(() => result.current[1]("-1"));

		const [, , , , , error] = result.current;
		expect(error).toBe(
			"Le numéro de l'étape doit être un entier positif ou nul.",
		);
	});

	it("reports no error when the analyser of the grafcet is disabled", () => {
		const { result } = setup(
			{ number: 3 },
			"number",
			undefined,
			Dialect.FR,
			true,
		);

		act(() => result.current[1]("-1"));

		expect(result.current[0]).toBe("-1");
		expect(result.current[5]).toBe(false);
	});

	it("saves the value written by the codec to the store", () => {
		const { result } = setup({ number: 3 });

		act(() => result.current[1]("7"));
		act(() => result.current[4]());

		expect(updateNodeData).toHaveBeenCalledWith("node-1", { number: 7 });
	});

	it("saves through the codec, a non-numeric value as empty", () => {
		const { result } = setup({ number: 3 });

		act(() => result.current[1]("abc"));
		act(() => result.current[4]());

		expect(updateNodeData).toHaveBeenCalledWith("node-1", { number: "" });
	});

	it("resets to the node data value when leaving editing mode without saving", () => {
		const { result } = setup({ number: 3 });

		act(() => result.current[3](true)); // setEditing(true)
		act(() => result.current[1]("5"));
		expect(result.current[0]).toBe("5");

		act(() => result.current[3](false)); // setEditing(false), discarding the edit

		expect(result.current[0]).toBe("3");
	});

	it("validates with the dialect of the project", () => {
		const analyseIsolated = jest.fn(() => []);
		jest
			.spyOn(GrafcetElementAnalyserFactory, "getAnalyser")
			.mockReturnValueOnce({ analyseIsolated } as never);
		const { result } = setup(
			{ number: 1 },
			"number",
			STEP_NUMBER_CODEC,
			Dialect.EN,
		);

		act(() => result.current[1]("2"));

		expect(analyseIsolated).toHaveBeenCalledWith(expect.anything(), {
			allowEmptyContent: true,
			dialect: Dialect.EN,
		});
	});
});
