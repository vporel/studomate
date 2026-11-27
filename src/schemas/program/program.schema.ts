/**
 * Les notations dans lesquelles un programme peut être écrit.
 */
import { Dialect } from "@/expression-language/dialect.enum";

export const PROGRAM_TYPES = ["grafcet", "ladder"] as const;

export type ProgramType = (typeof PROGRAM_TYPES)[number];

export const PROGRAM_TYPE_LABELS: Record<ProgramType, string> = {
	grafcet: "Grafcet",
	ladder: "Ladder",
};

/**
 * Un programme porté par un projet — une unité de logique exécutable, quelle que soit la
 * notation. Ne porte que ce que le niveau projet doit connaître : identité, nom et notation ;
 * tout le reste est spécifique à la notation et y reste.
 */
export default abstract class Program {
	id: string;
	name: string;
	abstract readonly type: ProgramType;
	excludedFromExecution: boolean = false;

	constructor(id: string, name: string) {
		this.id = id;
		this.name = name;
	}

	abstract copy(): Program;

	abstract isEmpty(): boolean;

	/** Whether analysis and compilation ignore the program while it is empty. */
	isSkippedWhenEmpty(): boolean {
		return false;
	}

	canBeExcludedFromExecution(): boolean {
		return true;
	}

	/** Whether the program takes part in analysis, compilation and simulation among those of the
	 * project. */
	isExecutedAmong(_programs: Record<string, Program>): boolean {
		return !this.excludedFromExecution;
	}

	/**
	 * Traduit les mots-clés des expressions de la notation d'un dialecte vers l'autre (voir
	 * `Project.setDialect`). Abstraite, pas optionnelle : chaque notation doit se prononcer —
	 * une notation dont les éléments référencent les variables par mnémonique sans expression
	 * textuelle (Ladder) fournit une implémentation vide explicite.
	 */
	abstract translateExpressionsKeywords(from: Dialect, to: Dialect): void;

	/**
	 * Rewrites the references to the renamed variables (`{ from: to }`) held by the program (see
	 * `Project.renameMnemonicReferences`). `dialect` is the one the expressions are written in.
	 */
	abstract renameVariableReferences(
		renames: Record<string, string>,
		dialect: Dialect,
	): void;

	/** Whether the program declares a name in the mnemonics' namespace (a timer block, for
	 * example): no variable nor other declaration of the project may then take `mnemonic`. */
	abstract claimsMnemonic(mnemonic: string): boolean;
}
