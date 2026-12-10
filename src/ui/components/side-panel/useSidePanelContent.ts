import { ProjectMode } from "@/ui/stores/project/project-mode.enum";
import { useShallow } from "zustand/shallow";
import { useProjectStore } from "../projects/ProjectContext";

/** What the side panel on the right of the editors shows; it is hidden when it shows nothing. */
export default function useSidePanelContent() {
	return useProjectStore(
		useShallow((state) => ({
			scene3d: !!state.ui.scene3dSidePanelVisible && !!state.project?.scene3d,
			watchTables:
				!!state.ui.watchTablesVisible && state.mode === ProjectMode.SIMULATION,
		})),
	);
}
