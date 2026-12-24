"use client";

import CrossReferenceMapper, {
	CrossReferenceLocation,
} from "@/bridge/cross-reference.mapper";
import CrossReferenceCollector from "@/project-analyser/cross-reference/cross-reference-collector";
import { useLocaleContext } from "@/ui/i18n/LocaleProvider";
import { useT } from "@/ui/i18n/useT";
import {
	Box,
	List,
	ListItemButton,
	TextField,
	Typography,
} from "@mui/material";
import { useMemo } from "react";
import { useProjectStore } from "../ProjectContext";
import useGotoProgram from "../useGotoProgram";
import { SCENE3D_CONFIGURATION_PAGE_DATA } from "@/ui/stores/project/pages-data";

type GotoLocation = (location: CrossReferenceLocation) => void;

function LocationGroup({
	title,
	emptyLabel,
	locations,
	onGoto,
}: {
	title: string;
	emptyLabel: string;
	locations: CrossReferenceLocation[];
	onGoto: GotoLocation;
}) {
	return (
		<Box sx={{ ml: 2, mt: 0.5 }}>
			<Typography variant="caption" color="text.secondary">
				{title}
			</Typography>
			{locations.length === 0 ? (
				<Typography variant="body2" sx={{ ml: 1, fontStyle: "italic" }}>
					{emptyLabel}
				</Typography>
			) : (
				<List dense disablePadding>
					{locations.map((location, index) => (
						<ListItemButton
							key={`${location.locationId}-${index}`}
							dense
							onClick={() => onGoto(location)}
						>
							<Typography variant="body2">{location.label}</Typography>
						</ListItemButton>
					))}
				</List>
			)}
		</Box>
	);
}

/**
 * Panneau « Références croisées » : pour chaque variable, ses lecteurs et ses écrivains, avec
 * navigation vers l'élément concerné. Recalculé à chaque rendu du projet tant qu'il est ouvert
 * (coût par ouverture, pas de cache — cf. CLAUDE.md).
 */
export default function CrossReferenceResult() {
	const t = useT("crossReference");
	const project = useProjectStore((s) => s.project);
	const filter = useProjectStore((s) => s.crossReferenceFilter);
	const exact = useProjectStore((s) => s.crossReferenceFilterExact);
	const setFilter = useProjectStore((s) => s.setCrossReferenceFilter);
	const pagesManager = useProjectStore((s) => s.pagesManager);
	const { locale } = useLocaleContext();
	const onGotoProgram = useGotoProgram();

	const gotoLocation = (location: CrossReferenceLocation) => {
		if (location.programType === "hmi") {
			pagesManager.openPage({
				id: location.programId,
				type: "hmi",
				title: project?.getHmiPage(location.programId)?.name ?? "",
			});
			return;
		}
		if (location.programType === "scene3d") {
			pagesManager.openPage(SCENE3D_CONFIGURATION_PAGE_DATA);
			return;
		}
		onGotoProgram(
			location.programId,
			location.programType,
			location.locationId,
		);
	};

	const rows = useMemo(() => {
		if (!project) return [];
		return CrossReferenceMapper.analyserToApp(
			CrossReferenceCollector.collect(project),
			project,
			locale,
		);
	}, [project, locale]);

	const needle = filter.trim().toLowerCase();
	const matchesNeedle = (name: string) =>
		exact ? name.toLowerCase() === needle : name.toLowerCase().includes(needle);
	const filteredRows = needle
		? rows.filter((row) => matchesNeedle(row.variableName))
		: rows;

	// Variables qui existent bien mais n'apparaissent nulle part : le collecteur ne produit de
	// ligne que pour les variables référencées, un filtre qui ne cible que celles-ci tomberait
	// sinon sur « aucune variable ne correspond ».
	const matchingUnreferencedVariables =
		needle && rows.length > 0 && filteredRows.length === 0
			? (project?.variables ?? []).filter((variable) =>
					matchesNeedle(variable.mnemonic),
				)
			: [];

	return (
		<>
			<TextField
				size="small"
				variant="standard"
				placeholder={t("filterPlaceholder")}
				value={filter}
				onChange={(event) => setFilter(event.target.value)}
				sx={{ mb: 1 }}
			/>
			<Box sx={{ overflow: "auto", flex: 1 }}>
				{rows.length === 0 && (
					<Typography sx={{ p: 2 }}>{t("noVariables")}</Typography>
				)}
				{rows.length > 0 && filteredRows.length === 0 && (
					<Typography sx={{ p: 2 }}>
						{matchingUnreferencedVariables.length === 1
							? t("noReferencesForVariable", {
									name: matchingUnreferencedVariables[0].mnemonic,
								})
							: matchingUnreferencedVariables.length > 1
								? t("noReferencesForMatch")
								: t("noMatch")}
					</Typography>
				)}
				{filteredRows.map((row) => (
					<Box key={row.variableName} sx={{ mb: 1.5 }}>
						<Typography variant="subtitle1" sx={{ fontFamily: "monospace" }}>
							{row.variableName}
						</Typography>
						<LocationGroup
							title={t("writtenBy")}
							emptyLabel={t("noWriters")}
							locations={row.writers}
							onGoto={gotoLocation}
						/>
						<LocationGroup
							title={t("readBy")}
							emptyLabel={t("noReaders")}
							locations={row.readers}
							onGoto={gotoLocation}
						/>
					</Box>
				))}
			</Box>
		</>
	);
}
