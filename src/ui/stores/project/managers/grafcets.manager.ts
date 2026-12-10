import Grafcet, { GRAFCET_NAME_LABEL } from "@/schemas/grafcet/grafcet.schema";
import MacroExpansionDuplicator from "@/schemas/project/macro-expansion-duplicator";
import { refuseEdit } from "../editability";
import Project from "@/schemas/project/project.schema";
import { ProgramType } from "@/schemas/program/program.schema";
import {
	GrafcetStoreManagers,
	GrafcetStoreValues,
	ProjectStoreGetFunction,
	ProjectStoreSetFunction,
	ProjectStoreState,
} from "../project.store";
import type {
	ProjectStoreAnalytics,
	ProjectStoreFeedback,
} from "../environment/project-store-environment";
import adoptRewrittenPrograms from "./rewritten-programs";
import type { StepNumberChange } from "@/schemas/grafcet/helpers/step-number-change.helper";
import AbstractProgramsManager from "./abstract-programs.manager";

export default class GrafcetsManager extends AbstractProgramsManager<
	Grafcet,
	GrafcetStoreValues,
	GrafcetStoreManagers
> {
	protected readonly programType: ProgramType = "grafcet";

	constructor(
		setStoreState: ProjectStoreSetFunction,
		getStoreState: ProjectStoreGetFunction,
		analytics: ProjectStoreAnalytics,
		feedback?: ProjectStoreFeedback,
	) {
		super(setStoreState, getStoreState, analytics, feedback);
	}

	protected getDocument(project: Project, id: string): Grafcet | undefined {
		return project.getGrafcet(id);
	}

	protected getStoresValues(
		state: ProjectStoreState,
	): Record<string, GrafcetStoreValues> {
		return state.grafcetsStoresValues;
	}

	protected setStoresValues(
		values: Record<string, GrafcetStoreValues>,
	): Partial<ProjectStoreState> {
		return { grafcetsStoresValues: values };
	}

	protected getStoresManagers(
		state: ProjectStoreState,
	): Record<string, GrafcetStoreManagers> {
		return state.grafcetsStoresManagers;
	}

	protected setStoresManagers(
		managers: Record<string, GrafcetStoreManagers>,
	): Partial<ProjectStoreState> {
		return { grafcetsStoresManagers: managers };
	}

	protected adoptDocument(
		managers: GrafcetStoreManagers,
		program: Grafcet,
	): void {
		managers.workflowManager.adoptGrafcet(program);
	}

	protected getAdoptedDocument(
		managers: GrafcetStoreManagers,
	): Grafcet | undefined {
		return managers.workflowManager.getGrafcet();
	}

	/** @param name Absent : auto-généré au format "Grafcet_N", unique parmi les programmes du
	 * projet (voir `Project.nextProgramName`). */
	newGrafcet(name?: string): Grafcet | null {
		const project = this.getStoreState().project;
		if (!project) return null;
		const resolvedName = name ?? project.nextProgramName(GRAFCET_NAME_LABEL);
		return this.createProgram(resolvedName, (p) =>
			p.createGrafcet(resolvedName),
		);
	}

	/**
	 * Adds the expansion of a new macro, without opening it. Outside the undo histories: removing
	 * the macro-step leaves its expansion in the project.
	 *
	 * @returns The id of the expansion, or null when the project cannot be edited.
	 */
	createMacroExpansion(): string | null {
		return this.addMacroExpansion((project) => project.createMacroExpansion());
	}

	/**
	 * Adds a full copy of a macro expansion as the expansion of a new macro (see
	 * `MacroExpansionDuplicator`).
	 *
	 * @returns The id of the copy, or null when there is nothing to copy.
	 */
	duplicateMacroExpansion(expansionId: string): string | null {
		return this.addMacroExpansion((project) =>
			MacroExpansionDuplicator.duplicate(project, expansionId),
		);
	}

	private addMacroExpansion(
		create: (project: Project) => Grafcet | null,
	): string | null {
		const project = this.getStoreState().project;
		if (!project) return null;
		if (refuseEdit(this.getStoreState(), "create macro expansion")) return null;
		const newProject = project.copy();
		const expansion = create(newProject);
		if (!expansion) return null;
		this.setStoreState(() => ({
			project: newProject,
			hasUnsavedChanges: true,
		}));
		return expansion.id;
	}

	/** The macro number is carried by the expansion, and shown by its macro-step. */
	setMacroNumber(expansionId: string, macroNumber: number | ""): void {
		const project = this.getStoreState().project;
		if (!project) return;
		if (refuseEdit(this.getStoreState(), "renumber macro-step")) return;
		const expansion = project.getGrafcet(expansionId);
		if (!expansion?.isMacroExpansion()) return;
		if (expansion.macroNumber === macroNumber) return;
		const newProject = project.copy();
		newProject.setMacroExpansionNumber(expansionId, macroNumber);
		this.setStoreState(() => ({
			project: newProject,
			hasUnsavedChanges: true,
		}));
		// A mounted store pushes its own copy back to the project on its next change.
		this.syncMountedStoresFromProject();
	}

	/**
	 * Makes the programs other than the grafcet being edited follow renumbered steps or macros.
	 * Their histories hold snapshots with the old numbers, so they are dropped.
	 */
	followStepNumberChanges(
		changes: StepNumberChange[],
		originGrafcetId: string,
	): void {
		const project = this.getStoreState().project;
		if (!project) return;
		const newProject = project.copy();
		newProject.followStepNumberChanges(changes, originGrafcetId);
		this.setStoreState(() => ({
			project: newProject,
			hasUnsavedChanges: true,
		}));
		adoptRewrittenPrograms(this.getStoreState(), newProject, project);
	}
}
