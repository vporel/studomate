# Expression parsing cache (`parseExpressionCached`)

The analyser and the pre-compiler lex/parse each expression via
`parseExpressionCached(expression, dialect)` (`parse-expression-cached.ts`), which memoizes
`{ tokens, ast }` per (expression, dialect) pair. **The returned AST is shared across all
callers.**

Invariant: **no code may mutate an AST node in place** (`node.x = ...`, `Object.assign(node, ...)`,
`node.trueBranch.push(...)`, etc.). Visitors that transform a tree (`SimplifierVisitor`,
`ReplacerVisitor`...) rebuild a new one (`{ ...node, left: ... }` / builders) and never touch the
input; any new visitor or analyser does the same. Outside production, the cached AST is
recursively frozen (`Object.freeze`), so an accidental mutation throws a `TypeError` immediately
in dev/test. Don't work around this freeze (no defensive `structuredClone` at the call site): fix
the offending consumer to be pure instead.

A visitor or pass that genuinely needs a mutable tree starts from an explicit
`new Lexer(dialect).tokenize(...)` / `new Parser(...).parse()`, outside the cache.
