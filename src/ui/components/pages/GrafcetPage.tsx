"use client";

import Grafcet from "@/schemas/grafcet/grafcet.schema";
import { Box } from "@mui/material";
import { GrafcetContextProvider } from "../grafcet/context/GrafcetContext";
import GrafcetFlow from "../grafcet/flow/GrafcetFlow";
import MacroExpansionHeader from "../grafcet/MacroExpansionHeader";
import GrafcetPropertiesPanel from "../grafcet/properties/GrafcetPropertiesPanel";
import GrafcetToolbar from "../grafcet/toolbar/GrafcetToolbar";
import { GrafcetToolbarDnDProvider } from "../grafcet/toolbar/GrafcetToolbarDnDContext";
import Page from "./Page";

const GrafcetPage = ({
	initialGrafcet,
	fitToContainer = false,
}: {
	initialGrafcet: Grafcet;
	/** Fits the grafcet to the space the page is given, instead of showing the full print page. */
	fitToContainer?: boolean;
}) => {
	return (
		<Page
			pageId={initialGrafcet.id}
			sx={{ flexDirection: "column", paddingBottom: fitToContainer ? 0 : 4 }}
		>
			<GrafcetContextProvider initialGrafcet={initialGrafcet}>
				<GrafcetToolbarDnDProvider>
					<GrafcetToolbar propertiesTool={!fitToContainer} />
					<MacroExpansionHeader />
					<Box sx={{ display: "flex", flex: 1, minHeight: 0 }}>
						<Box sx={{ flex: 1, minWidth: 0 }}>
							<GrafcetFlow fitToContainer={fitToContainer} />
						</Box>
						{!fitToContainer && <GrafcetPropertiesPanel />}
					</Box>
				</GrafcetToolbarDnDProvider>
			</GrafcetContextProvider>
		</Page>
	);
};

export default GrafcetPage;
