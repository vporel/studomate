import { Dialect } from "@/expression-language/dialect.enum";
import Action, { ActionType } from "@/schemas/grafcet/action.schema";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import ActionHelper from "@/schemas/grafcet/helpers/action.helper";
import StepHelper from "@/schemas/grafcet/helpers/step.helper";
import MacroStepHelper from "@/schemas/grafcet/helpers/macro-step.helper";
import TransitionHelper from "@/schemas/grafcet/helpers/transition.helper";
import Program from "@/schemas/program/program.schema";
import Step from "@/schemas/grafcet/step.schema";
import Transition from "@/schemas/grafcet/transition.schema";
import { expressionRefs, identifierName } from "./expression-refs";
import { RawReference } from "./cross-reference.types";

/** What the diagram writes in the step, `null` while it has no activity variable. */
function stepLabelOf(
	step: Step | null,
	grafcet: Grafcet,
): string | number | null {
	if (!step || StepHelper.getVariableMnemonic(step, grafcet) === null)
		return null;
	return StepHelper.isEntryOrExit(step.data)
		? StepHelper.getLabel(step.data, grafcet.macroNumber)
		: StepHelper.getValidNumber(step.data);
}

/**
 * A transition upstream of a macro-step activates the entry step of its expansion, one downstream
 * deactivates its exit step.
 */
function macroTransitionReferences(
	transition: Transition,
	grafcet: Grafcet,
	programs: Record<string, Program>,
): RawReference[] {
	const sides = [
		{
			kind: "grafcet-macro-entry" as const,
			getMnemonic: (n: number) => MacroStepHelper.getEntryMnemonic(n),
			getSteps: () =>
				TransitionHelper.getSuccessorSteps(transition.id, grafcet, programs),
		},
		{
			kind: "grafcet-macro-exit" as const,
			getMnemonic: (n: number) => MacroStepHelper.getExitMnemonic(n),
			getSteps: () =>
				TransitionHelper.getPredecessorSteps(transition.id, grafcet),
		},
	];
	return sides.flatMap(({ kind, getMnemonic, getSteps }) => {
		let steps: ReturnType<typeof getSteps> = [];
		try {
			steps = getSteps();
		} catch {
			steps = [];
		}
		return steps.flatMap((step): RawReference[] => {
			if (step.type !== "macro-step") return [];
			const macroNumber = MacroStepHelper.getMacroNumber(step.data, programs);
			if (macroNumber === null) return [];
			return [
				{
					variableName: getMnemonic(macroNumber),
					access: "write",
					programId: grafcet.id,
					programType: "grafcet",
					locationId: transition.id,
					locationKind: kind,
					locationParams: { macroNumber },
				},
			];
		});
	});
}

function transitionReferences(
	transition: Transition,
	grafcet: Grafcet,
	dialect: Dialect,
): RawReference[] {
	const { reads, writes } = expressionRefs(
		transition.getFullExpression(),
		dialect,
	);
	const base = {
		programId: grafcet.id,
		programType: "grafcet" as const,
		locationId: transition.id,
		locationKind: "grafcet-transition" as const,
		locationParams: {},
	};
	return [
		...reads.map((variableName) => ({
			...base,
			variableName,
			access: "read" as const,
		})),
		...writes.map((variableName) => ({
			...base,
			variableName,
			access: "write" as const,
		})),
	];
}

function actionReferences(
	action: Action,
	grafcet: Grafcet,
	dialect: Dialect,
): RawReference[] {
	if (action.data.type === ActionType.TEXT) return [];

	let step: Step | null = null;
	try {
		step = ActionHelper.getStep(action.id, grafcet);
	} catch {
		step = null;
	}
	const stepNumber = stepLabelOf(step, grafcet);
	const locationParams: Record<string, string | number> =
		stepNumber === null ? {} : { stepNumber };
	const base = {
		programId: grafcet.id,
		programType: "grafcet" as const,
		locationId: action.id,
		locationParams,
	};
	const refs: RawReference[] = [];

	for (const line of action.getExpressionLines()) {
		if (action.data.type === ActionType.BOOLEAN_VARIABLE) {
			const name = identifierName(line, dialect);
			if (name) {
				refs.push({
					...base,
					variableName: name,
					access: "write",
					locationKind: "grafcet-action-boolean",
				});
			}
			continue;
		}
		const { reads, writes } = expressionRefs(line, dialect);
		writes.forEach((variableName) =>
			refs.push({
				...base,
				variableName,
				access: "write",
				locationKind: "grafcet-action-assign",
			}),
		);
		reads.forEach((variableName) =>
			refs.push({
				...base,
				variableName,
				access: "read",
				locationKind: "grafcet-action-assign",
			}),
		);
	}
	return refs;
}

function stepReferences(step: Step, grafcet: Grafcet): RawReference[] {
	//The entry and exit variables are written by the transitions around the macro-step
	const stepNumber = StepHelper.getValidNumber(step.data);
	if (stepNumber === null) return [];
	return [
		{
			variableName: StepHelper.getStepVariableMnemonic(stepNumber),
			access: "write",
			programId: grafcet.id,
			programType: "grafcet",
			locationId: step.id,
			locationKind: "grafcet-step",
			locationParams: { stepNumber },
		},
	];
}

/**
 * All the variable references (reads and writes) held by a grafcet: identifiers of the
 * receptivities (read), targets of the boolean and assignment actions (write) and their
 * right-hand sides (read), and the synthetic variable `Xn` of each numbered step (written by
 * the step). The XE and XS variables of a macro are written by the transitions around its
 * macro-step. Never throws.
 */
export default function collectGrafcetReferences(
	grafcet: Grafcet,
	dialect: Dialect,
	programs: Record<string, Program> = {},
): RawReference[] {
	return [
		...Object.values(grafcet.transitions).flatMap((transition) => [
			...transitionReferences(transition, grafcet, dialect),
			...macroTransitionReferences(transition, grafcet, programs),
		]),
		...Object.values(grafcet.actions).flatMap((action) =>
			actionReferences(action as Action, grafcet, dialect),
		),
		...Object.values(grafcet.steps).flatMap((step) =>
			stepReferences(step as Step, grafcet),
		),
	];
}
