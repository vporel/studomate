/**
 * Ce que la simulation a à annoncer à l'utilisateur.
 *
 * Le manager décrit **ce qui s'est passé** ; l'implémentation décide **comment le dire**.
 * Sans cette séparation, le manager portait directement les appels à react-toastify et la
 * rédaction des messages — impossible à tester, et à réutiliser hors interface.
 */
export type AnalysisSummary = {
	analysedElements: number;
	errors: number;
	warnings: number;
};

export type SimulationFailure =
	| { step: "pre-compilation"; errorsCount: number }
	| { step: "compilation"; errorsCount: number };

export default interface SimulationNotifier {
	analysisCompleted(summary: AnalysisSummary): void;
	simulationStarting(): void;
	simulationCouldNotStart(failure: SimulationFailure): void;
	/**
	 * Le cycle automate a échoué : la simulation s'est arrêtée d'elle-même. `reason` porte le
	 * message lisible de l'exception à l'origine du crash (division par zéro dynamique, etc.)
	 * quand il a pu être résolu.
	 */
	simulationCrashed(reason?: string): void;
	/**
	 * Le navigateur a bloqué l'ouverture automatique de l'onglet de la scène 3D. `open` rouvre
	 * l'onglet et doit être appelé depuis un geste de l'utilisateur.
	 */
	scene3dOpenBlocked(open: () => void): void;
	/** The browser refused to open the HMI simulation tab; `open` retries from a click. */
	hmiSimulationOpenBlocked(open: () => void): void;
	/** Entering the simulation opened its view (HMI or 3D scene) on its own, for the first time. */
	simulationViewAutoOpened(): void;
}
