import { ElementType } from "@/schemas/grafcet/element.schema";
import { useGrafcetStore, useGrafcetStoreApi } from "../context/GrafcetContext";
import useElementError from "../nodes/useElementError";

/** Binds a text field to the data of an element. */
export default function useElementTextProperty(
	elementId: string,
	elementType: ElementType,
	toData: (text: string) => Record<string, unknown>,
) {
	const store = useGrafcetStoreApi();
	const workflowManager = useGrafcetStore((state) => state.workflowManager);
	const getError = useElementError(elementId, elementType);

	return {
		getError: (text: string) => getError(toData(text)),
		onCommit: (text: string) => {
			//A field also saves when it goes away, which a deletion of its element causes
			if (!store.getState().grafcet.getElementById(elementId)) return;
			workflowManager.updateNodeData(elementId, toData(text));
		},
	};
}
