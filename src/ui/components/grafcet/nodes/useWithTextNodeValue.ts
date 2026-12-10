import { ElementType } from "@/schemas/grafcet/element.schema";
import useCanEditActivePage from "@/ui/components/projects/useCanEditActivePage";
import {
	Dispatch,
	SetStateAction,
	useCallback,
	useEffect,
	useState,
} from "react";
import { useGrafcetStore } from "../context/GrafcetContext";
import useElementError from "./useElementError";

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
	/** Stable across renders. Replaces `valueProperty`. */
	codec?: TextNodeValueCodec,
): [
	value: string,
	setValue: (newValue: string) => void,
	editing: boolean,
	setEditing: Dispatch<SetStateAction<boolean>>,
	saveValue: () => void,
	error: string | false,
] {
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
	const getError = useElementError(nodeId, nodeType);
	const toData = useCallback(
		(text: string): Record<string, unknown> =>
			codec ? codec.write(text) : { [valueProperty]: text },
		[codec, valueProperty],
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
			setError(getError(toData(newValue)));
		},
		[toData, getError],
	);

	return [value, setValue, editing, setEditing, saveValue, error];
}
