const RE_EXPORT = /^\s*export\s+(\*|type\s+\{|\{)[^;]*?\bfrom\s+["']/m;

const DOM_USAGE =
	/@testing-library\/(react|dom|user-event)\b|\brenderHook\b|from\s+["']react-dom(\/client)?["']|\b(document|window)\./;

const JSDOM_PRAGMA = /@jest-environment\s+jsdom\b/;

export function isBarrelFile(source: string): boolean {
	return RE_EXPORT.test(source);
}

export function needsJsdomPragma(source: string): boolean {
	return DOM_USAGE.test(source) && !JSDOM_PRAGMA.test(source);
}
