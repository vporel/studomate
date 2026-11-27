export type ProjectPreCompilerErrorSource = {
	sourceType:
		| "grafcet"
		| "grafcet-step"
		| "grafcet-macro-step"
		| "grafcet-transition"
		| "grafcet-action"
		| "ladder"
		| "ladder-section";
	sourceId: string;
};

export class ProjectPreCompilerErrorSourceBuilder {
	static buildGrafcetSource(grafcetId: string): ProjectPreCompilerErrorSource {
		return { sourceType: "grafcet", sourceId: grafcetId };
	}

	static buildStepSource(stepId: string): ProjectPreCompilerErrorSource {
		return { sourceType: "grafcet-step", sourceId: stepId };
	}

	static buildMacroStepSource(
		macroStepId: string,
	): ProjectPreCompilerErrorSource {
		return { sourceType: "grafcet-macro-step", sourceId: macroStepId };
	}

	static buildTransitionSource(
		transitionId: string,
	): ProjectPreCompilerErrorSource {
		return { sourceType: "grafcet-transition", sourceId: transitionId };
	}

	static buildActionSource(actionId: string): ProjectPreCompilerErrorSource {
		return { sourceType: "grafcet-action", sourceId: actionId };
	}

	static buildLadderSectionSource(
		sectionId: string,
	): ProjectPreCompilerErrorSource {
		return { sourceType: "ladder-section", sourceId: sectionId };
	}
}

/**
 * Thrown by the sub-compilers when an expression cannot be compiled.
 * Carries the location of the error in the project structure.
 *
 * `message` reste un texte technique (message brut de l'exception, pour le log et les tests) :
 * le pré-compilateur est une couche domaine et ne produit pas de texte destiné à l'affichage.
 * Le message lisible dans la langue de l'interface se dérive de `cause` via
 * `SimulatorExceptionsMapper`, côté `src/bridge/`.
 */
export default class ProjectPreCompilerError extends Error {
	readonly source: ProjectPreCompilerErrorSource;
	readonly cause?: unknown;

	constructor(
		source: ProjectPreCompilerErrorSource,
		message: string,
		cause?: unknown,
	) {
		super(message);
		this.source = source;
		this.cause = cause;
	}
}
