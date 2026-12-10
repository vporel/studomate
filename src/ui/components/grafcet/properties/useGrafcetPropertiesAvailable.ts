import { useProjectStore } from "@/ui/components/projects/ProjectContext";
import useSidePanelContent from "@/ui/components/side-panel/useSidePanelContent";
import {
	canEditProject,
	isPageEditingEnabled,
} from "@/ui/stores/project/editability";

/**
 * Whether the properties panel of a grafcet can be shown: while it can be edited, and without
 * the side panel, next to which the canvas would be left too narrow.
 */
export default function useGrafcetPropertiesAvailable(
	grafcetId: string,
): boolean {
	const canEdit = useProjectStore(
		(state) => canEditProject(state) && isPageEditingEnabled(state, grafcetId),
	);
	const sidePanel = useSidePanelContent();
	return canEdit && !sidePanel.scene3d && !sidePanel.watchTables;
}
