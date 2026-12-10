"use client";

import { useAppContext } from "@/ui/components/AppContext";
import AppTool from "@/ui/components/app-toolbar/AppTool";
import { useT } from "@/ui/i18n/useT";
import ViewSidebarOutlinedIcon from "@mui/icons-material/ViewSidebarOutlined";
import { useGrafcetStore } from "../context/GrafcetContext";
import useGrafcetPropertiesAvailable from "../properties/useGrafcetPropertiesAvailable";

/** Shows or hides the properties panel. */
export default function GrafcetPropertiesTool() {
	const t = useT("grafcetEditor.properties");
	const { viewAppearance, setViewAppearance } = useAppContext();
	const grafcetId = useGrafcetStore((state) => state.grafcet.id);
	const available = useGrafcetPropertiesAvailable(grafcetId);

	return (
		<AppTool
			name="grafcet-properties"
			label={t("title")}
			disabled={!available}
			pressed={available && viewAppearance.grafcetProperties}
			onClick={() =>
				setViewAppearance((view) => ({
					...view,
					grafcetProperties: !view.grafcetProperties,
				}))
			}
		>
			<ViewSidebarOutlinedIcon />
		</AppTool>
	);
}
