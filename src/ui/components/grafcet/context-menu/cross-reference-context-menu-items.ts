import type {
	ContextMenuItemType,
	MenuTranslate,
} from "@/ui/lib/context-menu/context-menu";

export type OpenCrossReferences = (variable: string, exact: boolean) => void;

/**
 * The « Cross-references » group of an element that carries a variable (`null` while it has
 * none, which disables the item). Empty when the project cannot show cross-references.
 */
export default function crossReferenceContextMenuItems(
	mnemonic: string | null,
	openCrossReferences: OpenCrossReferences | null,
	t: MenuTranslate,
): ContextMenuItemType[][] {
	if (!openCrossReferences) return [];
	return [
		[
			{
				label: t("crossReferences"),
				disabled: mnemonic === null,
				onClick: () => {
					if (mnemonic !== null) openCrossReferences(mnemonic, true);
				},
			},
		],
	];
}
