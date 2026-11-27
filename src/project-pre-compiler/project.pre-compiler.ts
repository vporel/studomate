import PLCVariable from "@/simulator/core/plc/plc-variable";
import Project from "@/schemas/project/project.schema";
import Variable from "@/schemas/variable/variable.schema";
import { Dialect } from "@/expression-language/dialect.enum";
import Program, { ProgramType } from "@/schemas/program/program.schema";
import Grafcet from "@/schemas/grafcet/grafcet.schema";
import Ladder from "@/schemas/ladder/ladder.schema";
import IdentifiersBuilder from "@/expression-language/ast/builders/identifiers.builder";
import ReplacerVisitor, {
	ReplacerVisitorReplacement,
} from "@/expression-language/ast/visitors/replacer.visitor";
import { TimerNode } from "@/expression-language/ast/nodes/blocks";
import { PreCompiledProgram } from "./pre-compiled-program";
import GrafcetPreCompiler, {
	isPreCompiledGrafcet,
} from "./pre-compilers/grafcet/grafcet.pre-compiler";
import LadderPreCompiler from "./pre-compilers/ladder/ladder.pre-compiler";
import VariableCompiler from "./pre-compilers/variable.pre-compiler";
import ProjectPreCompilerError from "./project.pre-compiler.error";

export type PreCompiledProject = {
	variables: PLCVariable[];
	programs: Record<string, PreCompiledProgram>;
};

/**
 * Une entrée par notation. Chaque pré-compilateur alimente lui-même `variables` avec les
 * variables qu'il génère.
 */
const PROGRAM_PRE_COMPILERS: Record<
	ProgramType,
	(
		program: Program,
		variables: PLCVariable[],
		dialect: Dialect,
		errors: ProjectPreCompilerError[],
		programs: Record<string, Program>,
	) => PreCompiledProgram
> = {
	grafcet: (program, variables, dialect, errors, programs) =>
		GrafcetPreCompiler.preCompile(
			program as Grafcet,
			variables,
			dialect,
			errors,
			programs,
		),
	ladder: (program, variables, dialect, errors) =>
		LadderPreCompiler.preCompile(program as Ladder, variables, dialect, errors),
};

export type ProjectPreCompilationResult = {
	errors: ProjectPreCompilerError[];
	result?: PreCompiledProject;
};

export default class ProjectPreCompiler {
	/**
	 * Compiles an entire project into a PreparedSimulation.
	 *
	 * All expressions (transitions, actions) are lexed, parsed, semantically
	 * analysed and simplified exactly once. The resulting PreparedSimulation
	 * is ready to be handed to a simulator without any further parsing.
	 *
	 * If any expression fails to compile, the result carries all collected
	 * errors (compilation does not stop on first error).
	 */
	static preCompile(
		project: Project,
		stepsVariables: Variable[],
		dialect: Dialect,
	): ProjectPreCompilationResult {
		const variables = [
			...VariableCompiler.compile(
				[...project.variables, ...stepsVariables],
				dialect,
			),
			...VariableCompiler.compileSystemVariables(),
		];
		const errors: ProjectPreCompilerError[] = [];
		const programs: Record<string, PreCompiledProgram> = {};

		for (const program of project.getAnalysedPrograms()) {
			const preCompiler = PROGRAM_PRE_COMPILERS[program.type];
			if (!preCompiler) {
				console.error(
					`Aucun pré-compilateur pour la notation "${program.type}"`,
				);
				continue;
			}
			programs[program.id] = preCompiler(
				program,
				variables,
				dialect,
				errors,
				project.programs,
			);
		}

		this.rebindStepReferencesToMemos(programs);

		return { errors, result: { variables, programs } };
	}

	/**
	 * Rewrites every reference of a receptivity to a step (`X{n}`, `XE{n}`, `XS{n}`) or to a
	 * macro-step (`XM{n}`) into the memory variable holding its value **frozen at the start of
	 * the cycle** (`stepsMemos`).
	 *
	 * Otherwise a receptivity reading a step of another grafcet would see the live value:
	 * depending on the order of the routines, it would observe the other grafcet before or after
	 * its clearings of the current cycle. The memo routine (see `GrafcetsCompiler`) only runs
	 * after all the grafcets, so that they all read the same situation: simultaneous clearing
	 * (rule 3).
	 *
	 * Actions are left untouched: they read the live values, and compare their own step
	 * (`stepNode`) with its memo to detect its edges on the current cycle.
	 */
	private static rebindStepReferencesToMemos(
		programs: Record<string, PreCompiledProgram>,
	): void {
		const memoNameByStepMnemonic = new Map<string, string>();
		for (const program of Object.values(programs)) {
			if (!isPreCompiledGrafcet(program)) continue;
			for (const [stepId, step] of program.steps) {
				const memo = program.stepsMemos.get(stepId);
				if (memo)
					memoNameByStepMnemonic.set(step.node.value, memo.variable.getName());
			}
			if (program.macroExpansion)
				memoNameByStepMnemonic.set(
					program.macroExpansion.activityNode.value,
					program.macroExpansion.activityMemo.variable.getName(),
				);
		}
		if (memoNameByStepMnemonic.size === 0) return;

		const replacementByStepMnemonic = new Map<
			string,
			ReplacerVisitorReplacement
		>(
			Array.from(memoNameByStepMnemonic, ([stepMnemonic, memoName]) => [
				stepMnemonic,
				{
					predicate: (node) =>
						node.type === "IDENTIFIER" && node.value === stepMnemonic,
					replacement: IdentifiersBuilder.buildIdentifierNode(memoName),
				},
			]),
		);
		const replacer = new ReplacerVisitor(
			Array.from(replacementByStepMnemonic.values()),
		);

		for (const program of Object.values(programs)) {
			if (!isPreCompiledGrafcet(program)) continue;
			//Timers and edges are evaluated at the head of their grafcet's routine and read the live
			//value of the program's own steps there. It differs from the memo after the
			//initialization routine, which runs after the memos: they see its activations one cycle
			//before the other grafcets do.
			const ownMnemonics = new Set(
				Array.from(program.steps.values(), (step) => step.node.value),
			);
			const headReplacer = new ReplacerVisitor(
				Array.from(replacementByStepMnemonic)
					.filter(([stepMnemonic]) => !ownMnemonics.has(stepMnemonic))
					.map(([, replacement]) => replacement),
			);
			for (const transition of program.transitions.values()) {
				transition.node = replacer.visit(transition.node);
				transition.pureNode = replacer.visit(transition.pureNode);
				transition.timers = transition.timers.map(
					(timer) => headReplacer.visit(timer) as TimerNode,
				);
				transition.edges = transition.edges.map((assignment) =>
					headReplacer.visit(assignment),
				);
			}
		}
	}
}
