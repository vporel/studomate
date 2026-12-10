import { isBarrelFile, needsJsdomPragma } from "./rules";

describe("isBarrelFile", () => {
	it.each([
		['export * from "./a";'],
		['export { default as A } from "./a";'],
		['export type { A } from "./a";'],
		['import x from "./x";\nexport {\n\tB,\n\tC,\n} from "./b";'],
	])("détecte une réexportation : %s", (source) => {
		expect(isBarrelFile(source)).toBe(true);
	});

	it.each([
		['import A from "./a";\nexport const REGISTRY = [A];'],
		["export default function f() {}"],
		["export { localValue };"],
		['// export * from "./a" mentioned in prose\nconst x = 1;'],
	])("laisse passer un module sans réexportation : %s", (source) => {
		expect(isBarrelFile(source)).toBe(false);
	});
});

describe("needsJsdomPragma", () => {
	const pragma = "/** @jest-environment jsdom */\n";

	it.each([
		['import { render } from "@testing-library/react";'],
		['import { screen } from "@testing-library/dom";'],
		['import userEvent from "@testing-library/user-event";'],
		["const { result } = renderHook(() => useX());"],
		['import { createRoot } from "react-dom/client";'],
		['import { flushSync } from "react-dom";'],
		["document.body.innerHTML = '';"],
		["window.dispatchEvent(new Event('resize'));"],
	])("exige le pragma pour : %s", (source) => {
		expect(needsJsdomPragma(source)).toBe(true);
		expect(needsJsdomPragma(pragma + source)).toBe(false);
	});

	it.each([
		['import { renderToStaticMarkup } from "react-dom/server";'],
		["expect(compile(project)).toEqual([]);"],
	])("n'exige rien sans accès au DOM : %s", (source) => {
		expect(needsJsdomPragma(source)).toBe(false);
	});
});
