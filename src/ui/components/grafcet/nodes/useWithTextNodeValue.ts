import { formatAnalysisIssue } from "@/bridge/analysis-issue-formatter";
import GrafcetElementAnalyserFactory from "@/project-analyser/analysers/grafcet/element-analyser.factory";
import { ElementType } from "@/schemas/grafcet/element.schema";
import useCanEditActivePage from "@/ui/components/projects/useCanEditActivePage";
import { useLocaleContext } from "@/ui/i18n/LocaleProvider";
import {
	Dispatch,
	SetStateAction,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from "react";
import { useGrafcetContext, useGrafcetStore } from "../context/GrafcetContext";

/** How the text typed in a node maps to its data, when it is more than one property. */
export type TextNodeValueCodec = {
	read(data: any): string;
	write(text: string): Record<string, unknown>;
};

export default function useWithTextNodeValue(
	nodeId: string,
	nodeType: ElementType,
	data: any,
	valueProperty: string,
	transformToNumberBeforeSave: boolean = false,
	/** Stable across renders. Replaces `valueProperty` and the number transformation. */
	codec?: TextNodeValueCodec,
): [
	value: string,
	setValue: (newValue: string) => void,
	editing: boolean,
	setEditing: Dispatch<SetStateAction<boolean>>,
	saveValue: () => void,
	error: string | false,
] {
	const { store } = useGrafcetContext();
	const { locale } = useLocaleContext();
	const workflowManager = useGrafcetStore((state) => state.workflowManager);
	const read = useCallback(
		(source: any): string =>
			codec ? codec.read(source) : source[valueProperty] + "",
		[codec, valueProperty],
	);
	const [value, _setValue] = useState(() => read(data));
	const canEdit = useCanEditActivePage();
	const [editing, setEditingState] = useState(false);
	const setEditing = useCallback<Dispatch<SetStateAction<boolean>>>(
		(next) =>
			setEditingState((previous) => {
				const value = typeof next === "function" ? next(previous) : next;
				return value && canEdit;
			}),
		[canEdit],
	);
	const [error, setError] = useState<string | false>(false);
	const analyser = useMemo(
		() => GrafcetElementAnalyserFactory.getAnalyser(nodeType),
		[nodeType],
	);
	const transformValue = useCallback(
		(v: string) => {
			let transformedValue: any = v;
			if (transformToNumberBeforeSave) {
				transformedValue =
					v === "" || isNaN(parseInt(v)) || parseInt(v) < 0 ? "" : parseInt(v);
			}
			return transformedValue;
		},
		[transformToNumberBeforeSave],
	);
	const toData = useCallback(
		(text: string): Record<string, unknown> =>
			codec ? codec.write(text) : { [valueProperty]: transformValue(text) },
		[codec, valueProperty, transformValue],
	);
	const saveValue = useCallback(() => {
		workflowManager.updateNodeData(nodeId, toData(value));
	}, [value, workflowManager, nodeId, toData]);

	useEffect(() => {
		if (!editing) {
			_setValue(read(data));
			setError(false);
		}
	}, [data, editing, read]);

	const setValue = useCallback(
		(newValue: string) => {
			_setValue(newValue);
			//Check errors
			const { grafcet, getDialect } = store!.getState();
			if (grafcet!.excludedFromExecution) {
				setError(false);
				return;
			}
			const elementCopy = grafcet!.getElementById(nodeId)!.copy();
			elementCopy.updateData(toData(newValue));
			const issues =
				analyser?.analyseIsolated(elementCopy, {
					allowEmptyContent: true,
					dialect: getDialect(),
				}) ?? [];
			const errors = issues.filter((issue) => issue.severity === "error");
			setError(
				errors.length > 0 ? formatAnalysisIssue(errors[0], locale) : false,
			);
		},
		[toData, nodeId, store, analyser, locale],
	);

	return [value, setValue, editing, setEditing, saveValue, error];
}
