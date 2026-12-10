"use client";
import { alpha, SxProps } from "@mui/material";
import Box from "@mui/material/Box";
import {
	TreeItemCheckbox,
	treeItemClasses,
	TreeItemContent,
	TreeItemGroupTransition,
	TreeItemIconContainer,
	TreeItemLabel,
	TreeItemRoot,
} from "@mui/x-tree-view/TreeItem";
import { TreeItemIcon } from "@mui/x-tree-view/TreeItemIcon";
import { TreeItemProvider } from "@mui/x-tree-view/TreeItemProvider";
import {
	useTreeItem,
	UseTreeItemParameters,
} from "@mui/x-tree-view/useTreeItem";
import { useTreeItemUtils } from "@mui/x-tree-view/hooks";
import * as React from "react";

export type CustomTreeItemStyles = {
	root?: SxProps;
	label?: SxProps;
	icon?: SxProps;
	input?: SxProps;
};

interface CustomTreeItemProps
	extends
		Omit<UseTreeItemParameters, "rootRef">,
		Omit<React.HTMLAttributes<HTMLLIElement>, "onFocus"> {
	IconComponent?: React.ElementType;
	/** Contenu affiché à droite du libellé, poussé en bout de ligne (ex. un tag "Principale" —
	 * voir `ExplorerHmiItems`). */
	trailing?: React.ReactNode;
	labelMode?: "normal" | "edit";
	inputProps?: {
		value?: string;
		onChange?: React.ChangeEventHandler<HTMLInputElement>;
		onBlur?: React.FocusEventHandler<HTMLInputElement>;
		onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
	};
	styles?: CustomTreeItemStyles;
	/** A click on the row selects the item without expanding or collapsing it. */
	expandFromIconOnly?: boolean;
}

export function isFromIconContainer(e: React.SyntheticEvent): boolean {
	return !!(e.target as Element).closest(`.${treeItemClasses.iconContainer}`);
}

const CustomTreeItem = React.forwardRef(function CustomTreeItem(
	props: CustomTreeItemProps,
	ref: React.Ref<HTMLLIElement>,
) {
	const {
		id,
		itemId,
		label,
		labelMode = "normal",
		disabled,
		children,
		IconComponent,
		trailing,
		inputProps,
		styles,
		expandFromIconOnly = false,
		...other
	} = props;

	const {
		getContextProviderProps,
		getRootProps,
		getContentProps,
		getIconContainerProps,
		getCheckboxProps,
		getLabelProps,
		getGroupTransitionProps,
		status,
	} = useTreeItem({ id, itemId, children, label, disabled, rootRef: ref });

	const { interactions } = useTreeItemUtils({ itemId, children });
	const inputRef = React.useRef<HTMLInputElement>(null);

	//`defaultMuiPrevented` drops MUI's own handling of the click, selection included
	const contentHandlers = expandFromIconOnly
		? {
				onClick: (e: React.MouseEvent & { defaultMuiPrevented?: boolean }) => {
					e.defaultMuiPrevented = true;
					if (!isFromIconContainer(e)) interactions.handleSelection(e);
				},
			}
		: undefined;
	const iconContainerHandlers = expandFromIconOnly
		? { onClick: (e: React.MouseEvent) => interactions.handleExpansion(e) }
		: undefined;

	React.useEffect(() => {
		if (labelMode === "edit" && inputRef.current) {
			inputRef.current.focus();
		}
	}, [labelMode]);

	const Icon = IconComponent as
		React.ComponentType<{ sx?: SxProps }> | undefined;

	return (
		<TreeItemProvider {...getContextProviderProps()}>
			<TreeItemRoot {...getRootProps(other)} sx={styles?.root}>
				<TreeItemContent {...getContentProps(contentHandlers)}>
					<TreeItemIconContainer
						className={treeItemClasses.iconContainer}
						{...getIconContainerProps(iconContainerHandlers)}
					>
						<TreeItemIcon status={status} />
					</TreeItemIconContainer>
					<TreeItemCheckbox {...getCheckboxProps()} />
					<Box
						sx={{ flexGrow: 1, display: "flex", alignItems: "center", gap: 1 }}
					>
						{Icon && <Icon sx={styles?.icon} />}
						{labelMode === "normal" ? (
							<TreeItemLabel {...getLabelProps()} sx={styles?.label} />
						) : (
							<Box
								component="input"
								ref={inputRef}
								sx={{
									outline: "none",
									border: "1px solid lightgray",
									backgroundColor: (th) => alpha(th.palette.primary.main, 0.05),
									color: (th) => th.palette.primary.main,
									width: "100%",
									height: "22px",
									...styles?.input,
								}}
								value={inputProps?.value}
								onChange={inputProps?.onChange}
								onClick={(e) => e.stopPropagation()}
								onBlur={(e) => inputProps?.onBlur?.(e)}
								onKeyDown={(e) => {
									e.stopPropagation();
									inputProps?.onKeyDown?.(e);
								}}
							/>
						)}
						{labelMode === "normal" && trailing}
					</Box>
				</TreeItemContent>
				{children && <TreeItemGroupTransition {...getGroupTransitionProps()} />}
			</TreeItemRoot>
		</TreeItemProvider>
	);
});

export default CustomTreeItem;
