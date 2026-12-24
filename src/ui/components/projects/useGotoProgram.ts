import { useT } from "@/ui/i18n/useT";
import { useCallback } from "react";
import type { PageData } from "@/ui/stores/project/project.store.types";
import { useProjectStore } from "./ProjectContext";

/**
 * Ouvre un programme (grafcet/ladder) et, si un élément est précisé, le met temporairement en
 * surbrillance et le ramène dans la zone visible une fois la page active — le `setTimeout` laisse le temps au manager de la page
 * cible de devenir actif (`getActiveStoreManagers` ne retourne que les managers de la page
 * courante).
 *
 * @param openPage Ouvre la page du programme et dit si elle l'est : par défaut elle s'ajoute aux
 * onglets ; un appelant dont les onglets sont fixes peut se contenter de sélectionner l'existant.
 */
export default function useGotoProgram(
	openPage?: (pageData: PageData) => boolean,
) {
	const project = useProjectStore((s) => s.project);
	const grafcetsManager = useProjectStore((s) => s.grafcetsManager);
	const laddersManager = useProjectStore((s) => s.laddersManager);
	const pagesManager = useProjectStore((s) => s.pagesManager);
	const t = useT("crossReference");

	return useCallback(
		(
			programId: string,
			programType: "grafcet" | "ladder",
			elementId?: string,
		) => {
			const name =
				programType === "grafcet"
					? (project?.getGrafcet(programId)?.name ?? t("unknownProgram"))
					: (project?.getLadder(programId)?.name ?? t("unknownProgram"));
			const pageData: PageData = {
				type: programType,
				id: programId,
				title: name,
			};
			if (openPage) {
				if (!openPage(pageData)) return;
			} else {
				pagesManager.openPage(pageData);
			}

			if (elementId) {
				setTimeout(() => {
					if (programType === "grafcet") {
						const managers = grafcetsManager.getActiveStoreManagers();
						if (!managers) return;
						managers.viewManager.temporarilyHighlightNodesAndEdges(
							[elementId],
							[],
							3000,
						);
						managers.viewManager.scrollToNode(elementId);
						return;
					}
					const managers = laddersManager.getActiveStoreManagers();
					if (!managers) return;
					managers.viewManager.temporarilyHighlightNodesAndEdges(
						[elementId],
						[],
						3000,
					);
					const section = project?.getLadder(programId)?.findElement(elementId)
						?.section;
					if (section) managers.viewManager.scrollToSection(section.id);
				}, 100);
			}
		},
		[project, grafcetsManager, laddersManager, pagesManager, openPage, t],
	);
}
