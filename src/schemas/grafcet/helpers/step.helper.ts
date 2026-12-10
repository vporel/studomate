import type Program from "@/schemas/program/program.schema";
import Action, { ACTION_HANDLE_SOURCE_NEXT } from "../action.schema";
import { ConnectionSide } from "../connection.schema";
import Grafcet from "../grafcet.schema";
import ActionHelper from "./action.helper";
import MacroStepHelper from "./macro-step.helper";
import StepReferralTarget from "../step-referral-target.schema";
import { XYPosition } from "../shared-types";
import Step, {
	StepData,
	STEP_HANDLE_SOURCE_ACTION,
	STEP_HANDLE_SOURCE_SUCCESSOR,
	STEP_HANDLE_TARGET_PREDECESSOR,
} from "../step.schema";

/** Distance, in px, between the left of a step and its first action. */
const STEP_FIRST_ACTION_OFFSET_X = 80;

export default class StepHelper {
	/**
	 * Whether the step data flags the step as initial. Works on plain data (e.g. React Flow node data).
	 */
	static isInitial(data: StepData): boolean {
		return data.initial === true;
	}

	/**
	 * Whether the step data carries a number. Works on plain data and also covers
	 * null/undefined, which imported or migrated data may carry despite the type.
	 */
	static hasNumber(data: StepData): data is StepData & { number: number } {
		return (
			data.number !== "" && data.number !== null && data.number !== undefined
		);
	}

	/**
	 * The step number when it is a valid one (an integer, 0 or more), `null` otherwise. Works on
	 * plain data and also covers null/undefined/"" which imported data may carry.
	 */
	static getValidNumber(data: StepData): number | null {
		const n = data.number;
		return typeof n === "number" && Number.isInteger(n) && n >= 0 ? n : null;
	}

	/** Whether the step data is that of the entry or exit step of a macro expansion. */
	static isEntryOrExit(data: StepData): boolean {
		return data.macroRole !== undefined;
	}

	/**
	 * Mnémonique de la variable synthétique X{n} associée à une étape numérotée n.
	 */
	static getStepVariableMnemonic(stepNumber: number): string {
		return `X${stepNumber}`;
	}

	/**
	 * Mnemonic of the activity variable of a step: X{n}, or XE{m} / XS{m} for the entry and exit
	 * steps of the expansion of macro m. `null` while the number it derives from is not valid.
	 */
	static getVariableMnemonic(step: Step, grafcet: Grafcet): string | null {
		if (grafcet.isMacroExpansion() && step.data.macroRole) {
			const macroNumber = MacroStepHelper.getValidNumber(grafcet);
			if (macroNumber === null) return null;
			return step.data.macroRole === "entry"
				? MacroStepHelper.getEntryMnemonic(macroNumber)
				: MacroStepHelper.getExitMnemonic(macroNumber);
		}
		const number = StepHelper.getValidNumber(step.data);
		return number === null ? null : StepHelper.getStepVariableMnemonic(number);
	}

	/** What the diagram writes in the step: its number, or E{m} / S{m} for entry and exit. */
	static getLabel(data: StepData, macroNumber: number | ""): string {
		if (data.macroRole)
			return `${data.macroRole === "entry" ? "E" : "S"}${macroNumber}`;
		return String(data.number);
	}

	/**
	 * Inverse of `getStepVariableMnemonic`: the step number encoded in an `X{n}`
	 * mnemonic, or `null` when the mnemonic does not follow the convention.
	 */
	static parseStepVariableMnemonic(mnemonic: string): number | null {
		const match = /^X(\d+)$/.exec(mnemonic);
		return match ? Number(match[1]) : null;
	}

	/** The valid numbers of the numbered steps of a grafcet (entry and exit steps have none). */
	private static getUsedNumbers(grafcet: Grafcet): number[] {
		return grafcet
			.getElementsByType<Step>("step")
			.filter((s) => !StepHelper.isEntryOrExit(s.data))
			.flatMap((s) => {
				const number = StepHelper.getValidNumber(s.data);
				return number === null ? [] : [number];
			});
	}

	private static getNumbersOfOtherGrafcets(
		grafcet: Grafcet,
		programs: Record<string, Program>,
	): Set<number> {
		return new Set(
			Object.values(programs)
				.filter(
					(program): program is Grafcet =>
						program.type === "grafcet" && program.id !== grafcet.id,
				)
				.flatMap((other) => StepHelper.getUsedNumbers(other)),
		);
	}

	/** Whether a step of the grafcet, or of any other grafcet of the project, has this number. */
	static isNumberTaken(
		number: number,
		grafcet: Grafcet,
		programs: Record<string, Program>,
	): boolean {
		return (
			StepHelper.getUsedNumbers(grafcet).includes(number) ||
			StepHelper.getNumbersOfOtherGrafcets(grafcet, programs).has(number)
		);
	}

	/**
	 * The number proposed to a new step: the one after the highest of the grafcet, skipping those
	 * used by any other grafcet of the project. The first numbered step of a grafcet starts from
	 * 0, or from m × 10 in the expansion of macro m.
	 *
	 * @param grafcet The grafcet receiving the step. It prevails over its copy in `programs`.
	 * @param previous The number just given to another step that the grafcet does not hold yet.
	 */
	static getNextAvailableNumber(
		grafcet: Grafcet,
		programs: Record<string, Program>,
		previous?: number,
	): number {
		const takenElsewhere = StepHelper.getNumbersOfOtherGrafcets(
			grafcet,
			programs,
		);
		const numbers = StepHelper.getUsedNumbers(grafcet);
		if (previous !== undefined) numbers.push(previous);
		let next =
			numbers.length > 0
				? Math.max(...numbers) + 1
				: (MacroStepHelper.getValidNumber(grafcet) ?? 0) * 10;
		while (takenElsewhere.has(next)) next++;
		return next;
	}

	/**
	 * Checks if the step has a predecessor element (no orphan step)
	 */
	static hasPredecessor(stepId: string, grafcet: Grafcet): boolean {
		const connectionsToStep = grafcet.getConnectionsByElementIdAndHandle(
			stepId,
			STEP_HANDLE_TARGET_PREDECESSOR,
		);
		return connectionsToStep.length > 0;
	}

	/**
	 * Checks if the step has a successor element (no orphan step)
	 */
	static hasSuccessor(stepId: string, grafcet: Grafcet): boolean {
		const connectionsFromStep = grafcet.getConnectionsByElementIdAndHandle(
			stepId,
			STEP_HANDLE_SOURCE_SUCCESSOR,
		);
		return connectionsFromStep.length > 0;
	}

	/**
	 * Returns the actions linked directly to the step, without the ones chained after them.
	 */
	static getDirectActions(stepId: string, grafcet: Grafcet): Action[] {
		const connectionsFromStep = grafcet.getConnectionsByElementIdAndHandle(
			stepId,
			STEP_HANDLE_SOURCE_ACTION,
		);
		const actions: Action[] = [];
		for (const connection of connectionsFromStep) {
			if (connection.target.type !== "action") {
				throw new Error(
					`Unexpected target type ${connection.target.type} on handle ${STEP_HANDLE_SOURCE_ACTION} of step ${stepId}`,
				);
			}
			const action = grafcet.getElementByIdAndType<Action>(
				connection.target.id,
				"action",
			);
			if (action) actions.push(action);
		}
		return actions;
	}

	/**
	 * Returns the actions that are activated by the step: the ones linked directly to it, each
	 * followed by the actions chained after it.
	 */
	static getActions(stepId: string, grafcet: Grafcet): Action[] {
		return StepHelper.getDirectActions(stepId, grafcet).flatMap((action) => [
			action,
			...ActionHelper.getChainFrom(action.id, grafcet),
		]);
	}

	private static getRightmostAction(
		stepId: string,
		grafcet: Grafcet,
	): Action | undefined {
		const actions = StepHelper.getActions(stepId, grafcet);
		if (actions.length === 0) return undefined;
		return actions.reduce((a, b) =>
			b.position.x + b.size.width > a.position.x + a.size.width ? b : a,
		);
	}

	/**
	 * Where a new action of the step goes: to the right of the step when it has none, otherwise
	 * flush against the right of its rightmost action, on the same line.
	 */
	static getNextActionPosition(stepId: string, grafcet: Grafcet): XYPosition {
		const step = grafcet.getElementById(stepId)!;
		const rightmost = StepHelper.getRightmostAction(stepId, grafcet);
		if (!rightmost)
			return {
				x: step.position.x + STEP_FIRST_ACTION_OFFSET_X,
				y: step.position.y,
			};
		return {
			x: rightmost.position.x + rightmost.size.width,
			y: rightmost.position.y,
		};
	}

	/**
	 * Source of the link of a new action of the step: the step itself when it has no action,
	 * otherwise the last action of the chain of its rightmost action.
	 */
	static getNextActionLinkSource(
		stepId: string,
		grafcet: Grafcet,
	): ConnectionSide {
		const rightmost = StepHelper.getRightmostAction(stepId, grafcet);
		if (!rightmost)
			return { type: "step", id: stepId, handle: STEP_HANDLE_SOURCE_ACTION };
		const last =
			ActionHelper.getChainFrom(rightmost.id, grafcet).at(-1) ?? rightmost;
		return { type: "action", id: last.id, handle: ACTION_HANDLE_SOURCE_NEXT };
	}

	/**
	 * Returns the step referrals (targets) that lead directly to the step.
	 */
	static getPredecessorReferrals(
		stepId: string,
		grafcet: Grafcet,
	): StepReferralTarget[] {
		return grafcet
			.getConnectionsByElementIdAndHandle(
				stepId,
				STEP_HANDLE_TARGET_PREDECESSOR,
			)
			.filter((connection) => connection.source.type === "step-referral-target")
			.map((connection) =>
				grafcet.getElementByIdAndType<StepReferralTarget>(
					connection.source.id,
					"step-referral-target",
				),
			)
			.filter((referral): referral is StepReferralTarget => !!referral);
	}
}
