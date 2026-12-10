import { Dialect } from "@/expression-language/dialect.enum";
import { getReceptivityEdgeInfo, setReceptivityEdge } from "./receptivity-edge";

describe("getReceptivityEdgeInfo", () => {
	const info = (expression: string) =>
		getReceptivityEdgeInfo(expression, Dialect.FR);

	it.each([
		["↑a", "rising"],
		["↓(a ET b)", "falling"],
		["↑x > 10", "rising"],
		["↑5s/X1", "rising"],
		["(↑a)", "rising"],
		["a", null],
		["a ET b", null],
	])("reads the edge applied to the whole of %s", (expression, outerEdge) => {
		expect(info(expression)).toEqual({ outerEdge, hasInnerEdge: false });
	});

	it.each(["↑a ET b", "a OU ↓b", "NON ↑a"])(
		"reports an edge that does not enclose %s",
		(expression) => {
			expect(info(expression)).toEqual({ outerEdge: null, hasInnerEdge: true });
		},
	);

	it("reports an edge nested in the outer one", () => {
		expect(info("↑(a ET ↓b)")).toEqual({
			outerEdge: "rising",
			hasInnerEdge: true,
		});
	});

	it.each([
		["", "empty"],
		[" \n ", "empty"],
		["a ET", "unreadable"],
		["a, b", "unreadable"],
		["a := b", "assignment"],
	])("tells why %j can take no edge", (expression, obstacle) => {
		expect(info(expression)).toBe(obstacle);
	});
});

describe("setReceptivityEdge", () => {
	const set = (expression: string, edge: "rising" | "falling" | null) =>
		setReceptivityEdge(expression, edge, Dialect.FR);

	it.each([
		["a", "↑a"],
		[" a ", "↑a"],
		["a ET b", "↑(a ET b)"],
		["(a ET b)", "↑(a ET b)"],
		["(a) ET (b)", "↑((a) ET (b))"],
		["5s/X1", "↑(5s/X1)"],
		["VRAI", "↑(VRAI)"],
		["a ET\nb", "↑(a ET\nb)"],
	])("wraps %j", (expression, expected) => {
		expect(set(expression, "rising")).toBe(expected);
	});

	it.each([
		["↑a", "↓a"],
		["↑(a ET\nb)", "↓(a ET\nb)"],
		["(↑a)", "(↓a)"],
	])("replaces the symbol of %j", (expression, expected) => {
		expect(set(expression, "falling")).toBe(expected);
	});

	it.each([
		["↑a", "a"],
		["↑ a", "a"],
		["↑(a ET b)", "a ET b"],
		["↑(a ET\nb)", "a ET\nb"],
		["↑(a) = (b)", "(a) = (b)"],
		["↑x > 10", "x > 10"],
		["(↑(a OU b))", "(a OU b)"],
		['↑(texte = ")")', 'texte = ")"'],
	])("removes the outer edge of %j", (expression, expected) => {
		expect(set(expression, null)).toBe(expected);
	});

	it("gives back the original text after wrapping and removing", () => {
		const expression = "a ET\n(b OU c)";
		expect(set(set(expression, "rising"), null)).toBe(expression);
	});

	it("leaves the text unchanged when the edge cannot be applied", () => {
		expect(set("↑a ET b", "rising")).toBe("↑a ET b");
		expect(set("a ET", "rising")).toBe("a ET");
		expect(set("a", null)).toBe("a");
		expect(set("↑a", "rising")).toBe("↑a");
	});

	it("reads the keywords of the dialect", () => {
		expect(setReceptivityEdge("a AND b", "falling", Dialect.EN)).toBe(
			"↓(a AND b)",
		);
	});
});
