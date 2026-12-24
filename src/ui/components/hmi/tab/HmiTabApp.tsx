"use client";

import { createBrowserHmiTransport } from "@/hmi-link/hmi-channel";
import {
	HmiRuntimeContext,
	type HmiRuntimeHook,
	type HmiRuntimeState,
} from "@/ui/components/hmi/view/hmi-runtime";
import { useT } from "@/ui/i18n/useT";
import PictureInPictureAltIcon from "@mui/icons-material/PictureInPictureAlt";
import { Box, Button, Typography } from "@mui/material";
import {
	useCallback,
	useEffect,
	useMemo,
	useState,
	useSyncExternalStore,
} from "react";
import { useStore } from "zustand";
import HmiTabCanvas from "./HmiTabCanvas";
import HmiTabView, { type HmiTabPhase } from "./hmi-tab-view";

const PHASE_KEYS = {
	waiting: "waiting",
	stopped: "stopped",
	running: "running",
	paused: "paused",
	"editor-closed": "editorClosed",
	"protocol-mismatch": "protocolMismatch",
} as const satisfies Record<HmiTabPhase, string>;

export default function HmiTabApp({ session }: { session: string }) {
	const [view, setView] = useState<HmiTabView | null>(null);

	useEffect(() => {
		const created = new HmiTabView({
			transport: createBrowserHmiTransport(session),
			now: () => performance.now(),
			onClose: () => window.close(),
		});
		setView(created);
		return () => {
			created.dispose();
			setView(null);
		};
	}, [session]);

	if (!view) return null;
	return <HmiTabContent view={view} />;
}

export function HmiTabContent({ view }: { view: HmiTabView }) {
	const t = useT("hmiEditor.tab");
	const { phase, pageId } = useSyncExternalStore(
		view.subscribe,
		view.getSnapshot,
		view.getSnapshot,
	);
	const project = useStore(view.runtime, (s) => s.project);
	const page = pageId
		? project?.getHmiPage(pageId)
		: project?.getMainHmiPage();
	const useRuntime = useMemo<HmiRuntimeHook>(
		() =>
			function useTabRuntime<T>(selector: (state: HmiRuntimeState) => T) {
				return useStore(view.runtime, selector);
			},
		[view],
	);
	const triggerEvent = useCallback(
		(widgetId: string, eventName: string) => {
			if (page) view.triggerEvent(page.id, widgetId, eventName);
		},
		[view, page],
	);
	const setValue = useCallback(
		(mnemonic: string, value: boolean | number) =>
			view.setValue(mnemonic, value),
		[view],
	);
	const projectName = project?.name;
	useEffect(() => {
		document.title = projectName
			? t("titleWithProject", { project: projectName })
			: t("title");
	}, [projectName, t]);

	return (
		<HmiRuntimeContext.Provider value={useRuntime}>
			<Box
				sx={{
					position: "fixed",
					inset: 0,
					display: "flex",
					flexDirection: "column",
					backgroundColor: "rgb(235,235,235)",
				}}
			>
				<Box
					sx={{
						display: "flex",
						alignItems: "center",
						gap: 2,
						px: 2,
						py: 1,
						backgroundColor: "white",
						borderBottom: "1px solid lightgray",
					}}
				>
					<Typography variant="subtitle2">{projectName}</Typography>
					<Typography
						variant="body2"
						role="status"
						sx={{ flex: 1, color: "text.secondary" }}
					>
						{t(PHASE_KEYS[phase])}
					</Typography>
					{(phase === "running" || phase === "paused") && (
						<Button
							size="small"
							startIcon={<PictureInPictureAltIcon />}
							onClick={() => view.requestDock()}
						>
							{t("dock")}
						</Button>
					)}
				</Box>
				{page && (
					<HmiTabCanvas
						key={page.id}
						page={page}
						onSetVariableValue={setValue}
						onTriggerEvent={triggerEvent}
					/>
				)}
				{project && !page && (
					<Typography sx={{ m: "auto", color: "text.secondary" }}>
						{t("noPage")}
					</Typography>
				)}
			</Box>
		</HmiRuntimeContext.Provider>
	);
}
