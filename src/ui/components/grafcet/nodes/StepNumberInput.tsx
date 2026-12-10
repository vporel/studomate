"use client";

import { CSSProperties, RefObject } from "react";

type StepNumberInputProps = {
	inputRef: RefObject<HTMLInputElement | null>;
	className: string;
	value: string;
	editing: boolean;
	onChange: (value: string) => void;
	onCommit: () => void;
	allowedCharacters?: RegExp;
	/** Completes or overrides the base style of the field. */
	style?: CSSProperties;
};

/** Text field restricted to digits (by default) through `keydown` (`type="number"` causes
 * issues when exporting the nodes to image). The value is only saved on `blur`, to avoid
 * saving several times when Enter is pressed. */
const StepNumberInput = ({
	inputRef,
	className,
	value,
	editing,
	onChange,
	onCommit,
	allowedCharacters = /^\d$/,
	style,
}: StepNumberInputProps) => (
	<input
		ref={inputRef}
		className={`node__input ${className} nodrag`}
		type="text"
		value={value}
		onChange={(e) => onChange(e.target.value)}
		onKeyDown={(e) => {
			if (e.key === "Enter" || e.key === "Escape") {
				inputRef.current?.blur();
			} else if (e.key.length == 1 && !allowedCharacters.test(e.key)) {
				e.preventDefault();
			}
		}}
		onBlur={onCommit}
		style={{
			width: "100%",
			height: "15px",
			padding: 0,
			textAlign: "center",
			border: "none",
			outline: "none",
			//A referral can overlap another element, which must stay visible
			backgroundColor: "transparent",
			pointerEvents: !editing ? "none" : "all",
			...style,
		}}
	/>
);

export default StepNumberInput;
