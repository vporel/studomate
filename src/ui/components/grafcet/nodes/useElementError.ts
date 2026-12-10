import { formatAnalysisIssue } from "@/bridge/analysis-issue-formatter";
import GrafcetElementAnalyserFactory from "@/project-analyser/analysers/grafcet/element-analyser.factory";
import { ElementType } from "@/schemas/grafcet/element.schema";
import { useLocaleContext } from "@/ui/i18n/LocaleProvider";
import { useCallback, useMemo } from "react";
import { useGrafcetContext } from "../context/GrafcetContext";

/**
 * Returns the first error an element would have with `newData`, `false` without any. A program
 * excluded from execution has none.
 */
export default function useElementError(
	elementId: string,
	elementType: ElementType,
): (newData: Record<string, unknown>) => string | false {
	const { store } = useGrafcetContext();
	const { locale } = useLocaleContext();
	const analyser = useMemo(
		() => GrafcetElementAnalyserFactory.getAnalyser(elementType),
		[elementType],
	);
	return useCallback(
		(newData) => {
			const { grafcet, getDialect } = store!.getState();
			const element = grafcet.getElementById(elementId);
			if (!element || grafcet.excludedFromExecution) return false;
			const elementCopy = element.copy();
			elementCopy.updateData(newData);
			const error = analyser
				?.analyseIsolated(elementCopy, {
					allowEmptyContent: true,
					dialect: getDialect(),
				})
				.find((issue) => issue.severity === "error");
			return error ? formatAnalysisIssue(error, locale) : false;
		},
		[store, elementId, analyser, locale],
	);
}
