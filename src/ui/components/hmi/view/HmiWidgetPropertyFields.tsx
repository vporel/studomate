"use client";

import { getBehaviorImposedData } from "@/schemas/hmi/hmi-widget-input-behavior";
import { HmiWidget, HmiWidgetData } from "@/schemas/hmi/hmi-widget.schema";
import { useHmiStore } from "@/ui/components/hmi/HmiContext";
import {
	HMI_WIDGET_UI,
	HmiWidgetPropertyField,
} from "@/ui/components/hmi/widgets/hmi-widget-ui";
import PropertyNumberField from "@/ui/components/properties/PropertyNumberField";
import PropertyTextField from "@/ui/components/properties/PropertyTextField";
import useFormatInputBehavior from "@/ui/components/variables/useFormatInputBehavior";
import {
	Box,
	Checkbox,
	FormControlLabel,
	MenuItem,
	TextField,
	Tooltip,
} from "@mui/material";
import { ReactNode } from "react";
import { useT } from "@/ui/i18n/useT";
import useBoundInputBehavior from "./useBoundInputBehavior";

type PropertyField = HmiWidgetPropertyField<HmiWidgetData>;

/** Regroupe deux champs couleur qui se suivent (Remplissage/Contour, Couleur allumé/éteint) pour
 * les poser sur une même ligne ; tout autre champ reste seul, dans l'ordre des descripteurs. */
export function groupPropertyFields<D>(
	fields: HmiWidgetPropertyField<D>[],
): (
	| HmiWidgetPropertyField<D>
	| [HmiWidgetPropertyField<D>, HmiWidgetPropertyField<D>]
)[] {
	const groups: (
		| HmiWidgetPropertyField<D>
		| [HmiWidgetPropertyField<D>, HmiWidgetPropertyField<D>]
	)[] = [];
	for (let i = 0; i < fields.length; i++) {
		const field = fields[i];
		const next = fields[i + 1];
		if (field.kind === "color" && next?.kind === "color") {
			groups.push([field, next]);
			i++;
		} else {
			groups.push(field);
		}
	}
	return groups;
}

/** Rend les champs spécifiques au type du widget dans le panneau Propriétés, à partir des
 * descripteurs déclaratifs de `HMI_WIDGET_UI[type].propertyFields` — le câblage vers `data` passe
 * par les `get`/`set` typés du descripteur. Les champs communs (Nom, Libellé, Variable liée) restent
 * dans `HmiWidgetPropertiesPanel`. */
const HmiWidgetPropertyFields = ({ widget }: { widget: HmiWidget }) => {
	const t = useT("hmiEditor");
	const updateWidget = useHmiStore((s) => s.updateWidget);
	const formatBehavior = useFormatInputBehavior();
	const fields = HMI_WIDGET_UI[widget.type].propertyFields as PropertyField[];

	const boundMnemonic = "variable" in widget.data ? widget.data.variable : null;
	const boundBehavior = useBoundInputBehavior(boundMnemonic);
	const imposed = getBehaviorImposedData(widget.type, boundBehavior);
	// Fields imposed by the bound input's behavior show the imposed value, read-only.
	const data = (
		imposed ? { ...widget.data, ...imposed } : widget.data
	) as HmiWidgetData;
	const isLocked = (field: PropertyField) =>
		!!imposed &&
		(field.kind === "select" || field.kind === "number") &&
		!!field.imposedByInputBehavior;
	const lockTooltip = t("panel.imposedByInputBehavior", {
		variable: boundMnemonic ?? "",
		behavior: formatBehavior(boundBehavior),
	});

	const apply = (
		data: HmiWidgetData,
		extra?: { size?: { width: number; height: number } },
	) =>
		updateWidget(widget.id, {
			data: data as Partial<HmiWidgetData>,
			...extra,
		});

	const renderField = (field: PropertyField): ReactNode => {
		if (field.kind === "checkbox") {
			return (
				<FormControlLabel
					control={
						<Checkbox
							size="small"
							checked={field.get(widget.data)}
							onChange={(e) => apply(field.set(widget.data, e.target.checked))}
						/>
					}
					label={t(field.label as never)}
					sx={{ "& .MuiFormControlLabel-label": { fontSize: 12 } }}
				/>
			);
		}

		if (field.kind === "select") {
			return (
				<TextField
					select
					fullWidth
					label={t(field.label as never)}
					size="small"
					disabled={isLocked(field)}
					value={field.get(data)}
					onChange={(e) =>
						apply(
							field.set(widget.data, e.target.value),
							field.widgetPatch?.(widget, e.target.value),
						)
					}
				>
					{field.options.map((option) => (
						<MenuItem key={option.value} value={option.value}>
							{t(option.label as never)}
						</MenuItem>
					))}
				</TextField>
			);
		}

		if (field.kind === "number") {
			return (
				<PropertyNumberField
					label={t(field.label as never)}
					value={field.get(data)}
					min={field.min}
					max={field.max}
					disabled={isLocked(field)}
					onCommit={(value) => apply(field.set(widget.data, value))}
				/>
			);
		}

		if (field.kind === "color") {
			return (
				<TextField
					label={t(field.label as never)}
					size="small"
					fullWidth
					type="color"
					value={field.get(widget.data)}
					onChange={(e) => apply(field.set(widget.data, e.target.value))}
				/>
			);
		}

		return (
			<PropertyTextField
				label={t(field.label as never)}
				value={field.get(widget.data)}
				multiline={field.multiline}
				minRows={field.multiline ? 2 : undefined}
				enterBreaksLine={field.multiline}
				onCommit={(value) => apply(field.set(widget.data, value))}
			/>
		);
	};

	// A disabled field does not emit mouse events: the tooltip listens on its wrapper.
	const renderWithLock = (field: PropertyField): ReactNode =>
		isLocked(field) ? (
			<Tooltip title={lockTooltip}>
				<Box>{renderField(field)}</Box>
			</Tooltip>
		) : (
			renderField(field)
		);

	return (
		<>
			{groupPropertyFields(fields).map((group) =>
				Array.isArray(group) ? (
					<Box key={group[0].label} sx={{ display: "flex", gap: 1 }}>
						<Box sx={{ flex: 1, minWidth: 0 }}>{renderWithLock(group[0])}</Box>
						<Box sx={{ flex: 1, minWidth: 0 }}>{renderWithLock(group[1])}</Box>
					</Box>
				) : (
					<Box key={group.label}>{renderWithLock(group)}</Box>
				),
			)}
		</>
	);
};

export default HmiWidgetPropertyFields;
