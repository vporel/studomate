"use client";

import Pane from "@/ui/lib/split-pane/Pane";
import SplitPane from "@/ui/lib/split-pane/SplitPane";
import dynamic from "next/dynamic";
import { useState } from "react";
import WatchTables from "../watch-tables/WatchTables";
import useSidePanelContent from "./useSidePanelContent";
import {
	getSidePanelSceneShare,
	setSidePanelSceneShare,
} from "@/persistence/preferences.storage";

//Three.js and WebGL are loaded when the scene is first shown.
const Scene3dSidePanel = dynamic(
	() => import("@/ui/components/3d-scene/Scene3dSidePanel"),
	{ ssr: false },
);

const DEFAULT_SCENE_SHARE = 55;
const MIN_PART_HEIGHT = 150;

/**
 * The 3D scene above the watch tables, each one taking the whole panel when it is alone. The
 * tree stays the same whichever parts are shown, so that the scene is not relinked when the watch
 * tables come and go.
 */
export default function SidePanel() {
	const { scene3d, watchTables } = useSidePanelContent();
	const [sceneShare, setSceneShare] = useState(
		() => getSidePanelSceneShare() ?? DEFAULT_SCENE_SHARE,
	);
	const both = scene3d && watchTables;

	return (
		<SplitPane split="horizontal">
			<Pane
				visible={scene3d}
				initialSize={both ? `${sceneShare}%` : undefined}
				minSize={both ? MIN_PART_HEIGHT : undefined}
				style={{ overflow: "hidden" }}
				onSizeChange={({ percent }) => {
					setSceneShare(percent);
					setSidePanelSceneShare(percent);
				}}
			>
				{scene3d && <Scene3dSidePanel />}
			</Pane>
			<Pane visible={watchTables} minSize={both ? MIN_PART_HEIGHT : undefined}>
				{watchTables && <WatchTables />}
			</Pane>
		</SplitPane>
	);
}
