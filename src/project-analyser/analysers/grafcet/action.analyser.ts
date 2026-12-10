import ActionHelper from "@/schemas/grafcet/helpers/action.helper";
import StepHelper from "@/schemas/grafcet/helpers/step.helper";
import MacroStepHelper from "@/schemas/grafcet/helpers/macro-step.helper";
import Program from "@/schemas/program/program.schema";
import { ASTNode } from "@/expression-language/ast/nodes/ast-node";
import FinderVisitor from "@/expression-language/ast/visitors/finder.visitor";
import { Dialect } from "@/expression-language/dialect.enum";
import { parseExpressionCached } from "@/expression-language/parse-expression-cached";
import { Environment } from "@/simulator/interpreter/environment/environment";
import SimplifierVisitor from "@/expression-language/interpreter/simplifier/simplifier.visitor";
import SemanticAnalyserVisitor from "@/simulator/interpreter/semantic-analyser/semantic-analyser.visitor";
import TypeAnalyserVisitor from "@/simulator/interpreter/semantic-analyser/type-analyser.visitor";
import Action, {
	ActionExecutionMode,
	ActionType,
} from "@/schemas/grafcet/action.schema";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import ProjectAnalyserIssue, {
	ProjectAnalyserIssueSource,
} from "@/project-analyser/project.analyser.issue";
import GrafcetElementAnalyser, {
	ElementAnalyseIsolatedOptions,
} from "./element.analyser";

export default class ActionAnalyser extends GrafcetElementAnalyser<Action> {
	/**
	 * Rules that apply to the action's own data, independently of the grafcet.
	 */
	analyseIsolated(
		action: Action,
		{ dialect }: ElementAnalyseIsolatedOptions,
	): ProjectAnalyserIssue[] {
		const source = {
			sourceType: "grafcet-action" as const,
			sourceId: action.id,
		};
		// Une action TEXTE (description littérale, niveau 1 de spécification GRAFCET, ex :
		// "serrer la pièce") est une forme normale et attendue, pas une erreur ni un oubli.
		if (action.data.type === ActionType.TEXT) return [];
		const issues: ProjectAnalyserIssue[] = [];

		// Expression must not be empty for non-TEXT actions
		if (!action.data.expression || action.data.expression.trim() === "") {
			issues.push(
				new ProjectAnalyserIssue("warning", "ACTION_EMPTY_EXPRESSION", source),
			);
		} else {
			this.collectInvalidExpression(issues, source, () => {
				action.getExpressionLines().forEach((line) => {
					const { ast: node } = parseExpressionCached(line, dialect);
					//An edge is the only thing reported about the line that holds it
					if (ActionAnalyser.containsEdge(node)) {
						issues.push(
							new ProjectAnalyserIssue(
								"error",
								"ACTION_EDGE_NOT_ALLOWED",
								source,
							),
						);
						return;
					}
					if (
						action.data.type === ActionType.BOOLEAN_VARIABLE &&
						node.type !== "IDENTIFIER"
					) {
						issues.push(
							new ProjectAnalyserIssue(
								"error",
								"ACTION_BOOLEAN_MUST_BE_IDENTIFIER",
								source,
							),
						);
					}
					if (action.data.type === ActionType.NUMERIC_VARIABLE) {
						if (node.type !== "ASSIGN_STATEMENT") {
							issues.push(
								new ProjectAnalyserIssue(
									"error",
									"ACTION_NUMERIC_MUST_BE_ASSIGNMENT",
									source,
								),
							);
						}
					}

					if (action.data.type === ActionType.STRING_VARIABLE) {
						if (node.type !== "ASSIGN_STATEMENT") {
							issues.push(
								new ProjectAnalyserIssue(
									"error",
									"ACTION_STRING_MUST_BE_ASSIGNMENT",
									source,
								),
							);
						}
					}
				});
			});
		}

		// ExecutionMode must be set and compatible with the action type
		if (
			!Action.isValidExecutionModeForType(
				action.data.type,
				action.data.executionMode,
			)
		) {
			issues.push(
				new ProjectAnalyserIssue(
					"error",
					"ACTION_INCOMPATIBLE_EXECUTION_MODE",
					source,
					{
						executionMode: action.data.executionMode ?? "",
						actionType: action.data.type,
					},
				),
			);
		}

		return issues;
	}

	/**
	 * The activity variables of the steps and macros of the grafcet and of every other executed
	 * grafcet. A grafcet that is not executed generates none: their names stay free.
	 */
	private static getStepVariableMnemonics(
		grafcet: Grafcet,
		programs: Record<string, Program>,
	): Set<string> {
		const others = Object.values(programs).filter(
			(program): program is Grafcet =>
				program.type === "grafcet" &&
				program.id !== grafcet.id &&
				program.isExecutedAmong(programs),
		);
		return new Set(
			[grafcet, ...others]
				.flatMap((member) => [
					...Object.values(member.steps).map((step) =>
						StepHelper.getVariableMnemonic(step, member),
					),
					MacroStepHelper.getActivityMnemonic(member),
				])
				.filter((mnemonic): mnemonic is string => mnemonic !== null),
		);
	}

	private static containsEdge(node: ASTNode): boolean {
		return new FinderVisitor("EDGE_EXPRESSION").visit(node).length > 0;
	}

	/**
	 * A chain of actions detached from any step is reported once, on its first action that is
	 * analysed in context (text actions are not), or on each of its actions when it loops.
	 */
	private static isFirstAnalysedOfChain(
		action: Action,
		grafcet: Grafcet,
	): boolean {
		if (ActionHelper.isInLoop(action.id, grafcet)) return true;
		let previous = ActionHelper.getPrevious(action.id, grafcet);
		while (previous?.type === "action") {
			if ((previous as Action).data.type !== ActionType.TEXT) return false;
			previous = ActionHelper.getPrevious(previous.id, grafcet);
		}
		return true;
	}

	/**
	 * Rules that require knowledge of the full grafcet.
	 */
	analyseInContext(
		action: Action,
		grafcet: Grafcet,
		env: Environment,
		dialect: Dialect,
		programs: Record<string, Program> = {},
	): ProjectAnalyserIssue[] {
		if (action.data.type === ActionType.TEXT) return [];

		const issues: ProjectAnalyserIssue[] = [];
		const source = {
			sourceType: "grafcet-action" as const,
			sourceId: action.id,
		};

		// Une connexion structurellement invalide (type inattendu) est déjà relevée par la
		// règle de niveau grafcet GRAFCET_CONNECTION_INVALID_TYPE ; on l'avale ici pour ne
		// pas rompre le contrat "l'analyse ne lève jamais".
		let step = null;
		let reportsDetachedChain = false;
		try {
			step = ActionHelper.getStep(action.id, grafcet);
			reportsDetachedChain =
				!step && ActionAnalyser.isFirstAnalysedOfChain(action, grafcet);
		} catch {
			return issues;
		}

		if (reportsDetachedChain) {
			issues.push(
				new ProjectAnalyserIssue(
					"error",
					"ACTION_NOT_CONNECTED_TO_STEP",
					source,
				),
			);
		}

		// Uniquement pour les actions booléennes (référence directe à la variable) : pour
		// NUMERIC_VARIABLE/STRING_VARIABLE, une affectation vers une variable IN ou d'un type
		// incompatible est déjà interceptée plus haut par SemanticAnalyserVisitor.
		let writtenVariableName: string | null = null;

		if (action.data.expression && action.data.expression.trim() !== "") {
			this.collectInvalidExpression(issues, source, () => {
				action.getExpressionLines().forEach((line) => {
					const { ast: node } = parseExpressionCached(line, dialect);
					//Already reported by `analyseIsolated`
					if (ActionAnalyser.containsEdge(node)) return;
					const semanticAnalyser = new SemanticAnalyserVisitor(env, {
						unauthorizedNodes: ["TIMER_BLOCK", "TIMER_STRING_DECLARATION"],
					});
					semanticAnalyser.visit(node);
					//Folds constant sub-expressions to catch errors only detectable once computed (e.g.
					//a literal division by zero) — the pre-compiler runs the same simplification, and any
					//error surfacing only there instead of here would mean this analyser is incomplete.
					new SimplifierVisitor().visit(node);
					const typeAnalyser = new TypeAnalyserVisitor(env);
					if (
						action.data.type === ActionType.BOOLEAN_VARIABLE &&
						node.type === "IDENTIFIER"
					) {
						writtenVariableName = node.value;
					}
					if (node.type === "ASSIGN_STATEMENT") {
						const assignedVariableType = typeAnalyser.visit(node.left);
						if (
							action.data.type === ActionType.NUMERIC_VARIABLE &&
							assignedVariableType !== "number"
						) {
							issues.push(
								new ProjectAnalyserIssue(
									"error",
									"ACTION_NUMERIC_TYPE_MISMATCH",
									source,
									{ actualType: assignedVariableType },
								),
							);
						}
						if (
							action.data.type === ActionType.STRING_VARIABLE &&
							assignedVariableType !== "string"
						) {
							issues.push(
								new ProjectAnalyserIssue(
									"error",
									"ACTION_STRING_TYPE_MISMATCH",
									source,
									{ actualType: assignedVariableType },
								),
							);
						}
					}
				});
			});
		}

		if (writtenVariableName) {
			if (
				env.existsVariableWithName(writtenVariableName) &&
				env.getVariableDirectionByName(writtenVariableName) === "IN"
			) {
				issues.push(
					new ProjectAnalyserIssue(
						"error",
						"ACTION_VARIABLE_IS_INPUT",
						source,
						{ variableName: writtenVariableName },
					),
				);
			}

			if (
				env.existsVariableWithName(writtenVariableName) &&
				env.isConstantByName(writtenVariableName)
			) {
				issues.push(
					new ProjectAnalyserIssue(
						"error",
						"ACTION_VARIABLE_IS_CONSTANT",
						source,
						{ variableName: writtenVariableName },
					),
				);
			}

			const stepVariableMnemonics = ActionAnalyser.getStepVariableMnemonics(
				grafcet,
				programs,
			);
			if (stepVariableMnemonics.has(writtenVariableName)) {
				issues.push(
					new ProjectAnalyserIssue(
						"error",
						"ACTION_STEP_VARIABLE_READONLY",
						source,
						{ variableName: writtenVariableName },
					),
				);
			}
		}

		if (
			step &&
			writtenVariableName &&
			action.data.type === ActionType.BOOLEAN_VARIABLE &&
			(action.data.executionMode === ActionExecutionMode.SET ||
				action.data.executionMode === ActionExecutionMode.RESET)
		) {
			const opposedMode =
				action.data.executionMode === ActionExecutionMode.SET
					? ActionExecutionMode.RESET
					: ActionExecutionMode.SET;
			// Une connexion structurellement invalide chez une action sœur est déjà relevée par
			// GRAFCET_CONNECTION_INVALID_TYPE ; on l'avale ici pour ne pas rompre le contrat
			// "l'analyse ne lève jamais".
			let siblingActions: Action[] = [];
			try {
				siblingActions = StepHelper.getActions(step.id, grafcet) as Action[];
			} catch {
				siblingActions = [];
			}
			const hasConflict = siblingActions.some(
				(sibling) =>
					sibling.id !== action.id &&
					sibling.data.type === ActionType.BOOLEAN_VARIABLE &&
					sibling.data.executionMode === opposedMode &&
					sibling.getExpressionLines()[0] === writtenVariableName,
			);
			if (hasConflict) {
				issues.push(
					new ProjectAnalyserIssue(
						"error",
						"ACTION_SET_RESET_CONFLICT_SAME_STEP",
						source,
						{ variableName: writtenVariableName },
					),
				);
			}
		}

		return issues;
	}

	private collectInvalidExpression(
		issues: ProjectAnalyserIssue[],
		source: ProjectAnalyserIssueSource,
		run: () => void,
	): void {
		try {
			run();
		} catch (e) {
			issues.push(
				new ProjectAnalyserIssue(
					"error",
					"ACTION_INVALID_EXPRESSION",
					source,
					{},
					e,
				),
			);
		}
	}
}
