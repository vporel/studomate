"use client";

import Grafcet from "@/schemas/grafcet/grafcet.schema";
import MacroStepHelper from "@/schemas/grafcet/helpers/macro-step.helper";
import { LadderRole } from "@/schemas/ladder/ladder.schema";
import Program from "@/schemas/program/program.schema";
import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import { useMemo } from "react";
import { useShallow } from "zustand/shallow";

/** `role` n'existe que pour un ladder — `undefined` pour un grafcet. */
export type ProjectProgram = {
	id: string;
	name: string;
	type: "grafcet" | "ladder";
	role?: LadderRole;
	/** Set for a macro expansion. `linked` is false when no macro-step points to it. */
	macro?: { number: number | ""; linked: boolean };
	/** Nesting level: a linked expansion comes right after the grafcet holding its macro-step. */
	depth: number;
};

const PROGRAM_TYPE_ORDER: Record<ProjectProgram["type"], number> = {
	ladder: 0,
	grafcet: 1,
};

/** Le Main apparaît toujours avant les ladders standards, quel que soit son nom. */
const LADDER_ROLE_ORDER: Record<LadderRole, number> = { main: 0, standard: 1 };

/** `ownerId|macroNumber` for a macro expansion, empty otherwise. */
function describeExpansion(
	grafcet: Grafcet,
	programs: Record<string, Program>,
): string {
	if (!grafcet.isMacroExpansion()) return "";
	const ownerId = MacroStepHelper.getOwner(grafcet, programs)?.id ?? "";
	return `${ownerId}|${grafcet.macroNumber}`;
}

/** Places each linked expansion after its owner, one level deeper. */
function nestExpansions(
	sorted: ProjectProgram[],
	ownerIds: Map<string, string>,
): ProjectProgram[] {
	const listed = new Set<string>();
	const result: ProjectProgram[] = [];
	const visit = (program: ProjectProgram, depth: number) => {
		if (listed.has(program.id)) return;
		listed.add(program.id);
		result.push({ ...program, depth });
		sorted
			.filter((child) => ownerIds.get(child.id) === program.id)
			.sort((a, b) => Number(a.macro!.number) - Number(b.macro!.number))
			.forEach((child) => visit(child, depth + 1));
	};
	sorted
		.filter((program) => !ownerIds.has(program.id))
		.forEach((program) => visit(program, 0));
	//Expansions that only contain each other have no root to be listed under
	sorted.forEach((program) => visit(program, 0));
	return result;
}

/**
 * Retourne la liste fusionnée et triée des grafcets et ladders du projet.
 *
 * Utilise `useShallow` sur des sélecteurs à valeurs primitives (ids, noms) pour éviter
 * les re-rendus infinis : si le sélecteur retournait des objets reconstruits à chaque
 * appel, la comparaison superficielle de Zustand échouerait systématiquement.
 */
export default function useProjectPrograms(): ProjectProgram[] {
	const grafcetsIds = useProjectStore(
		useShallow((state) =>
			state.project ? Object.keys(state.project.grafcets) : [],
		),
	);
	const grafcetsNames = useProjectStore(
		useShallow((state) =>
			state.project
				? Object.values(state.project.grafcets).map((g) => g.name)
				: [],
		),
	);
	const grafcetsExpansions = useProjectStore(
		useShallow((state) => {
			const project = state.project;
			return project
				? Object.values(project.grafcets).map((g) =>
						describeExpansion(g, project.programs),
					)
				: [];
		}),
	);
	const laddersIds = useProjectStore(
		useShallow((state) =>
			state.project ? Object.keys(state.project.ladders) : [],
		),
	);
	const laddersNames = useProjectStore(
		useShallow((state) =>
			state.project
				? Object.values(state.project.ladders).map((l) => l.name)
				: [],
		),
	);
	const laddersRoles = useProjectStore(
		useShallow((state) =>
			state.project
				? Object.values(state.project.ladders).map((l) => l.role)
				: [],
		),
	);

	return useMemo(() => {
		const ownerIds = new Map<string, string>();
		const programs: ProjectProgram[] = [
			...grafcetsIds.map((id, i): ProjectProgram => {
				const program = {
					id,
					name: grafcetsNames[i],
					type: "grafcet" as const,
					depth: 0,
				};
				if (!grafcetsExpansions[i]) return program;
				const [ownerId, number] = grafcetsExpansions[i].split("|");
				if (ownerId) ownerIds.set(id, ownerId);
				return {
					...program,
					macro: {
						number: number === "" ? "" : Number(number),
						linked: ownerId !== "",
					},
				};
			}),
			...laddersIds.map((id, i) => ({
				id,
				name: laddersNames[i],
				type: "ladder" as const,
				role: laddersRoles[i],
				depth: 0,
			})),
		];

		programs.sort((a, b) => {
			const typeOrder = PROGRAM_TYPE_ORDER[a.type] - PROGRAM_TYPE_ORDER[b.type];
			if (typeOrder !== 0) return typeOrder;
			const roleOrder =
				LADDER_ROLE_ORDER[a.role ?? "standard"] -
				LADDER_ROLE_ORDER[b.role ?? "standard"];
			if (roleOrder !== 0) return roleOrder;
			return a.name.localeCompare(b.name);
		});
		return nestExpansions(programs, ownerIds);
	}, [
		grafcetsIds,
		grafcetsNames,
		grafcetsExpansions,
		laddersIds,
		laddersNames,
		laddersRoles,
	]);
}
