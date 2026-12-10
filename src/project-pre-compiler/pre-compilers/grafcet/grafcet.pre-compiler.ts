import MemoVariableGenerator from "@/project-pre-compiler/memo-variable.generator";
import { PreCompiledProgram } from "@/project-pre-compiler/pre-compiled-program";
import IdentifiersBuilder from "@/expression-language/ast/builders/identifiers.builder";
import { IdentifierNode } from "@/expression-language/ast/nodes/identifiers";
import { ASTNode } from "@/expression-language/ast/nodes/ast-node";
import PLCVariable from "@/simulator/core/plc/plc-variable";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import MacroStepHelper from "@/schemas/grafcet/helpers/macro-step.helper";
import Program from "@/schemas/program/program.schema";
import { Dialect } from "@/expression-language/dialect.enum";
import ProjectPreCompilerError, {
	ProjectPreCompilerErrorSourceBuilder,
} from "@/project-pre-compiler/project.pre-compiler.error";
import ActionPreCompiler, { PreCompiledAction } from "./action.pre-compiler";
import StepPreCompiler, { PreCompiledStep } from "./step.pre-compiler";
import TransitionPreCompiler, {
	PreCompiledTransition,
} from "./transition.pre-compiler";

export type PreCompiledMacroStep = {
	expansionId: string;
	/** XM variable of the macro-step. */
	activityNode: IdentifierNode;
};

/**
 * All compiled artifacts of a single Grafcet.
 * Keys are the original element ids from the schema.
 */
export type PreCompiledGrafcet = {
	type: "grafcet";
	steps: Map<string, PreCompiledStep>;
	/** The networks of the grafcet holding at least one initial step. `macroActivityNodes` are
	 * the XM variables of their macro-steps. */
	initializationNetworks: {
		stepIds: string[];
		initialStepIds: string[];
		macroActivityNodes: IdentifierNode[];
	}[];
	/** The macro-steps of the grafcet, by element id. */
	macroSteps: Map<string, PreCompiledMacroStep>;
	/** Set for a macro expansion only: its XM variable and the memory holding it. */
	macroExpansion: {
		activityNode: IdentifierNode;
		activityMemo: { variable: PLCVariable; node: IdentifierNode };
	} | null;
	stepsMemos: Map<
		string,
		{
			variable: PLCVariable;
			node: IdentifierNode;
		}
	>;
	transitions: Map<string, PreCompiledTransition>;
	actions: Map<string, PreCompiledAction | undefined | null>; //Some actions can be null if they are of type TEXT (purely descriptive, no runtime effect)
	/**
	 * Une variable de mémoire booléenne par transition, destinée à porter l'état de la
	 * réceptivité **seule** (indépendamment de l'activité des étapes amont) pour l'affichage.
	 * `node` est la réceptivité pré-compilée où chaque `TimerNode` est remplacé par une lecture
	 * de sa variable de sortie : la logique de franchissement a déjà fait avancer la tempo ce
	 * cycle-ci, l'observation ne fait que lire le résultat (pas de double avance).
	 */
	transitionObservations: Map<string, { variable: PLCVariable; node: ASTNode }>;
	/**
	 * One boolean memory variable per transition that has both upstream and downstream steps.
	 * It holds the transition's full firing condition, evaluated once per cycle before any step
	 * is deactivated or activated.
	 */
	firedVariables: Map<string, { variable: PLCVariable; node: IdentifierNode }>;
};

/**
 * Rétrécit un programme pré-compilé opaque vers sa forme GRAFCET.
 * C'est la notation qui fournit son garde de type : le niveau projet n'a pas à connaître
 * la forme du pré-compilé.
 */
export function isPreCompiledGrafcet(
	program: PreCompiledProgram,
): program is PreCompiledGrafcet {
	return program.type === "grafcet";
}

export default class GrafcetPreCompiler {
	static preCompile(
		grafcet: Grafcet,
		variables: PLCVariable[],
		dialect: Dialect,
		errors: ProjectPreCompilerError[],
		programs: Record<string, Program>,
	): PreCompiledGrafcet {
		const steps: PreCompiledGrafcet["steps"] = new Map();
		const stepsMemos: PreCompiledGrafcet["stepsMemos"] = new Map();
		const transitions: PreCompiledGrafcet["transitions"] = new Map();
		const actions: PreCompiledGrafcet["actions"] = new Map();

		//The transition and action pre-compilers add their own variables to the list, so the
		//taken names are read from it each time
		const createMemo = () => {
			const variable = MemoVariableGenerator.generate(
				"boolean",
				new Set(variables.map((v) => v.getName())),
			);
			variables.push(variable);
			return {
				variable,
				node: IdentifiersBuilder.buildIdentifierNode(variable.getName()),
			};
		};

		for (const step of Object.values(grafcet.steps)) {
			try {
				steps.set(step.id, StepPreCompiler.preCompile(step, grafcet));
				stepsMemos.set(step.id, createMemo());
			} catch (e) {
				const message = e instanceof Error ? e.message : String(e);
				const source = ProjectPreCompilerErrorSourceBuilder.buildStepSource(
					step.id,
				);
				errors.push(
					e instanceof ProjectPreCompilerError
						? e
						: new ProjectPreCompilerError(source, message, e),
				);
			}
		}

		for (const transition of Object.values(grafcet.transitions)) {
			try {
				transitions.set(
					transition.id,
					TransitionPreCompiler.preCompile(
						transition,
						grafcet,
						variables,
						dialect,
						programs,
					),
				);
			} catch (e) {
				const message = e instanceof Error ? e.message : String(e);
				const source =
					ProjectPreCompilerErrorSourceBuilder.buildTransitionSource(
						transition.id,
					);
				errors.push(
					e instanceof ProjectPreCompilerError
						? e
						: new ProjectPreCompilerError(source, message, e),
				);
			}
		}

		for (const action of Object.values(grafcet.actions)) {
			try {
				const result = ActionPreCompiler.preCompile(
					action,
					grafcet,
					variables,
					dialect,
				);
				if (!result) continue;
				actions.set(action.id, result);
			} catch (e) {
				const message = e instanceof Error ? e.message : String(e);
				const source = ProjectPreCompilerErrorSourceBuilder.buildActionSource(
					action.id,
				);
				errors.push(
					e instanceof ProjectPreCompilerError
						? e
						: new ProjectPreCompilerError(source, message, e),
				);
			}
		}

		const transitionObservations: PreCompiledGrafcet["transitionObservations"] =
			new Map();
		for (const [transitionId, preCompiledTransition] of transitions) {
			const { variable } = createMemo();
			transitionObservations.set(transitionId, {
				variable,
				node: preCompiledTransition.pureNode,
			});
		}

		const firedVariables: PreCompiledGrafcet["firedVariables"] = new Map();
		for (const [transitionId, preCompiledTransition] of transitions) {
			if (
				preCompiledTransition.predecessorStepsMnemonics.length === 0 ||
				preCompiledTransition.successorStepsMnemonics.length === 0
			)
				continue;
			firedVariables.set(transitionId, createMemo());
		}

		const buildMacroActivityNode = (expansion: Grafcet) => {
			const mnemonic = MacroStepHelper.getActivityMnemonic(expansion);
			if (mnemonic === null)
				throw new Error(`Expansion ${expansion.id} has no valid macro number`);
			return IdentifiersBuilder.buildIdentifierNode(mnemonic);
		};

		const macroSteps: PreCompiledGrafcet["macroSteps"] = new Map();
		for (const macroStep of grafcet.getMacroSteps()) {
			try {
				const expansion = MacroStepHelper.getExpansion(
					macroStep.data,
					programs,
				);
				if (!expansion)
					throw new Error(`Macro-step ${macroStep.id} has no expansion`);
				macroSteps.set(macroStep.id, {
					expansionId: expansion.id,
					activityNode: buildMacroActivityNode(expansion),
				});
			} catch (e) {
				errors.push(
					new ProjectPreCompilerError(
						ProjectPreCompilerErrorSourceBuilder.buildMacroStepSource(
							macroStep.id,
						),
						e instanceof Error ? e.message : String(e),
						e,
					),
				);
			}
		}

		let macroExpansion: PreCompiledGrafcet["macroExpansion"] = null;
		if (
			grafcet.isMacroExpansion() &&
			MacroStepHelper.getValidNumber(grafcet) !== null
		) {
			macroExpansion = {
				activityNode: buildMacroActivityNode(grafcet),
				activityMemo: createMemo(),
			};
		}

		const initializationNetworks: PreCompiledGrafcet["initializationNetworks"] =
			grafcet.getStepNetworks(programs).flatMap((network) => {
				const stepIds = network.map((s) => s.id).filter((id) => steps.has(id));
				const initialStepIds = stepIds.filter((id) => steps.get(id)!.initial);
				const macroActivityNodes = network.flatMap(
					(s) => macroSteps.get(s.id)?.activityNode ?? [],
				);
				return initialStepIds.length > 0
					? [{ stepIds, initialStepIds, macroActivityNodes }]
					: [];
			});

		return {
			type: "grafcet",
			steps,
			initializationNetworks,
			macroSteps,
			macroExpansion,
			stepsMemos,
			transitions,
			actions,
			transitionObservations,
			firedVariables,
		};
	}
}
