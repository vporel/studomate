# CLAUDE.md

Instructions for any AI assistant working on this repository. Folders with their own rules carry
a local `CLAUDE.md` (listed under "Local instructions" below).

## The project

**Studomate** is a learning tool for teaching, designing, and simulating automation
logic, currently covering GRAFCET, Ladder, and animated HMI, with variables shared
across all three. See `README.md` for the full presentation.

### Project scale: keep optimizations proportionate

The projects handled here are small: grafcets with a few dozen elements, a handful of
programs, a few dozen variables, a handful of projects in `localStorage`. An O(n²) operation
at these sizes is a few thousand operations, imperceptible.

Do not propose (or implement on the strength of an audit suggestion alone) caching
mechanisms invalidated by hash/mutation counter, cross-pass memoization, dedup of recomputation
between "Analyze" and "Simulate", etc.: the gain is nil at this scale and the cost is an
invalidation state machine that becomes a source of subtle bugs. Optimizations that pay off
**per simulation cycle** (PLC loop) or **per keystroke** (editing) can be justified; those that
pay off **once per explicit user action** (opening a project, running an analysis, entering
simulation, exporting) are almost never justified. When in doubt, measure before adding
complexity.

**Compiling the expression AST into JS closures / resolving identifiers by slot**: ruled out.
The gain (3–10× on expression evaluation cost) is imperceptible at this scale once per-cycle
allocations are eliminated (the PLC's `Environment` is built once, `EvaluatorVisitor` is reused
across routines). The cost is real: the AST would stop being a neutral data-IR (shared by the
simplifier, the replacer, the finder, the semantic analyser and the evaluator; serializable,
inspectable, freezable in dev) and become a function graph tied to the JS runtime. **Only worth
revisiting** on a _measured_ simulation performance problem: start with slot resolution before
considering closures.

## Architecture, in brief

```
src/schemas/           domain model (Grafcet, Project, Variable, commands...)
src/hardware/           static descriptors of hardware models (pins, capabilities, limits) + registry,
                        and the Arduino serial link (remote I/O protocol, STK500 flasher)
src/expression-language/  expression language (AND/OR/NOT, FR/EN dialects): neutral
                        module with no dependencies; used by both the compiler and editing
src/project-analyser/  project analysis (business rules, never throws: collects issues)
src/project-pre-compiler/  lexes/parses/analyses/simplifies expressions once and for all
src/project-compiler/  produces the executable program (PLCRoutine[]) from the pre-compiled form
src/simulator/          expression-language lexer/parser/interpreter + PLC engine
src/hmi-link/            messages between the editor and the HMI simulation browser tab (transport in `src/lib/tab-link/`)
src/bytecode/           bytecode for embedded targets: format, generator (from the compiled
                        project), verifier, admissibility check; target-independent, the Arduino
                        pin mapping is an adapter (`arduino-io-bindings.ts`)
src/3d-scenes/          3D simulation scenes (versioned: <scene>/vN/): descriptors, physical models, fixed-step stepper, editor/scene-tab
                        link protocol (rendering lives in `src/ui/`)
src/bridge/             mappers between the domain/analysis and the UI (exceptions, variables, issues)
src/lib/                neutral utilities (array, object, heartbeat), no domain dependency
src/persistence/        migrations (project shape + localStorage layout) + repositories (localStorage, Supabase cloud, hybrid) + share tokens
src/ui/                 Next.js (App Router) + zustand stores + MUI components
src/training/            training module and step identifiers (course order), neutral root module
src/whats-new/          "what's new" carousel: version check and slide ids, neutral root module
src/app-info.ts         app identity (name, tagline, `APP_VERSION`...), neutral root module
src/user-profile/       user profile model (database-side schema, not part of the project schema), neutral root module
```

`src/ui/lib/` only holds generic, project-agnostic code that could be copied to another
project as is (boxes, context menu, split pane, platform detection...). Anything that knows the
Studomate domain (schemas, stores, i18n keys, app identity) belongs elsewhere. `src/ui/utils/`
holds pure editing/geometry logic specific to an editor (`grafcet/`, `ladder/`).

Dependencies flow top to bottom in this list: the domain never depends on the UI. A project
has a `dialect` (FR/EN) that travels with it: this is not a UI preference, it's a property of
the expressions it contains.

The interface languages are `LOCALES` (`src/i18n/config.ts`: `fr`, `en`, `es`), distinct from the
two dialects. Only French has its own expression keywords: every other locale suggests the EN
dialect and the English template mnemonics (`defaultDialectForLocale`, `localizeProject`). Never
branch on `locale === "en"` to mean "not French": iterate over `LOCALES`, or test
`locale === "fr"`. A figure whose text is translated has one variant per non-French locale
(`name-en.svg`, `name-es.svg`) next to the French `name.svg`; a figure without translatable text
has none.

`src/bridge/` only contains mappers where the UI is one of the two ends (domain/analysis ↔
UI). A mapper between two internal layers stays in the layer concerned: `PlcVariablesMapper`
(environment ↔ PLC) lives in `src/simulator/`, and `SchemaVariablesMapper` (schema →
environment) in `src/project-analyser/`.

Expression ASTs returned by `parseExpressionCached` are shared and frozen outside production:
**never mutate an AST node in place**, in any visitor or pass (details in
`src/expression-language/CLAUDE.md`).

Stack: Next.js (App Router, Turbopack), React, MUI, React Flow (`@xyflow/react`), zustand stores
created with `createStore` (not the `create` hook), Supabase, Sentry, Jest. Node ≥ 20. Read
`package.json` for versions, never quote them from memory. Short identifiers always come from
`createRandomId()` (`src/ids.ts`).

## Local instructions

Read the local file before working in its area, including when the change starts elsewhere:

| File                                    | Covers                                                                    | Read it also when…                                               |
| --------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `src/persistence/CLAUDE.md`             | accounts and cloud storage, browser storage keys, migrations             | a change to `src/schemas/` alters the shape of persisted data    |
| `src/templates/CLAUDE.md`               | project templates                                                         | `PROJECT_SCHEMA_VERSION` is bumped                               |
| `src/3d-scenes/CLAUDE.md`               | 3D scene versioning                                                       | touching a scene's rendering in `src/ui/components/3d-scene/`    |
| `firmwares/CLAUDE.md`                   | firmware version and hex rebuild                                          | touching the VM core or the remote I/O protocol in `src/hardware/` |
| `src/whats-new/CLAUDE.md`               | `APP_VERSION`, `WHATS_NEW_VERSION`, the carousel                          | shipping a notable new feature                                    |
| `src/expression-language/CLAUDE.md`     | expression parsing cache, AST immutability                                | writing a visitor or a pass over expressions anywhere             |
| `src/ui/stores/project/CLAUDE.md`       | store environment, editability, `EmbeddedApp`                             | adding a side effect to a manager, using `EmbeddedApp`           |
| `src/ui/pdf/CLAUDE.md`                  | PDF export                                                                | touching `src/ui/lib/drawing/`                                    |
| `src/app/[locale]/CLAUDE.md`            | public pages and SEO                                                      | editing `public.json`, the manual, training texts or `src/ui/components/public-pages/` |
| `src/i18n/CLAUDE.md`                    | user manual content                                                       | adding anything to `manual.json`                                  |

## Versioned artifacts: ask whether the current version is deployed

Four things carry a version that users or boards depend on: the project shape
(`PROJECT_SCHEMA_VERSION` and its migrations), each 3D scene (`vN/` folders), the Arduino firmware
(`SHIPPED_FIRMWARE_VERSION`), and the "what's new" release (`WHATS_NEW_VERSION`). Before changing
one of them, **ask the developer whether its current version has already been deployed**:

- not deployed: edit the current version in place;
- deployed: create the next version (new migration, new `vN+1` folder, incremented firmware
  version). For `WHATS_NEW_VERSION`, the developer chooses the number: never guess it.

The local `CLAUDE.md` of each area says how.

## Commands

```bash
npm run dev      # dev server (Turbopack)
npm run build    # production build
npm test         # full Jest suite
npm run lint     # ESLint
npx tsc --noEmit # type checking
```

GitHub Actions CI: these four commands run on Node 22 on every push/PR to `main` and
`develop`.

**Verification cadence during a multi-step task**: don't re-run `npx tsc
--noEmit`/`npm run lint`/the full `npm test` suite after every small step. Run them at the end of
the task (or suggest running them along the way if a step is genuinely risky). Exception: a change
touching a very large number of files (import renaming, etc.) justifies an immediate full pass.
Mid-task, only run tests created by or affected by the change in progress
(`npx jest path/to/file.test.ts`), never the whole suite.

**`npm run build`: don't run it as a routine verification step.** `tsc --noEmit` + `lint` +
targeted tests already cover type-safety and correctness. Reach for it only when a change
plausibly breaks the build in a way the others can't catch (new/changed Server Component ↔
Client Component prop boundaries, new routes/dynamic segments, `next.config`, env vars, how
`EmbeddedApp` or `@mui/x-data-grid` is imported, etc.).

## Repository conventions

Enforced by tooling, no need to remember them: multi-level relative imports and `nanoid` imports
(ESLint `no-restricted-imports`), `navigator.platform` (`no-restricted-properties`), direct
`localStorage`/`sessionStorage` access outside `src/persistence/` and tests
(`no-restricted-globals`), barrel `index.ts` files and the `@jest-environment jsdom` pragma on DOM
tests (`tests/conventions/`), em dashes in i18n messages
(`src/i18n/messages/messages.punctuation.test.ts`).

- **Imports**: alias `@/...` for anything in `src/`, `@tests/...` for `tests/`. One level up
  (`../sibling`) is acceptable.
- **No barrel files**: an `index.ts` may hold logic (a registry, migration chaining), never
  re-exports.
- **`*.d.ts` files**: `src/types/` only contains `declare module` shims for untyped third-party
  packages. Any other `.d.ts` is co-located with the module it describes.
- **`export default`** for the main class/value of a file (schemas, commands, mappers,
  repositories, analysers...), secondary types/constants as named exports.
- **Tests**: co-located next to the file under test (`fileName.test.ts`), except
  `tests/integration/` (analysis → compilation → simulation pipeline), `tests/conventions/`
  (repository-wide checks) and `tests/utils/` (shared factories, `@tests/utils/...`). A very long
  test file may be split into sub-files named after the tested file plus a theme
  (`project.schema.copy.test.ts`); a sub-file only tests the file whose name it carries.
- **Test environment**: the global `testEnvironment` is `node`. A test touching the DOM declares
  `/** @jest-environment jsdom */` at the top.
- **Platform detection**: `navigator.userAgentData.platform` with a fallback to
  `navigator.userAgent` (`src/ui/lib/platform.ts`).
- **Modals**: their visibility lives in the relevant zustand store when it is shared between
  components or openable from several places (shortcuts, menus...). A modal that opens and closes
  itself keeps its visibility in local React state.
- **Business rules on the schema live with the schema**: when code checks or derives something
  from a schema entity's structure (a ladder is empty, a program is executed, a page is the main
  one, a variable is read-only...), write that rule once, as a named method, and call it
  everywhere. Look for an existing method or helper first. Placement:
  - a **method of the class** (`Ladder.isEmpty()`, `Project.getMainHmiPage()`) when the rule only
    involves the object and its children;
  - a **helper next to it** (`src/schemas/<entity>/helpers/`, static, taking the data) when
    callers hold plain data (React Flow nodes, raw JSON) or the rule spans several entities;
  - a **`src/ui/utils/<editor>/` function** for editing geometry (grid footprints, collisions).

  `Project` only holds what belongs to the collection itself (the single Main, a mnemonic unique
  across the project, renaming everywhere): a question about a program's content is a method of
  that program, abstract on `Program` when `Project` must ask it without knowing the type
  (`claimsMnemonic`, `renameVariableReferences`). `Project` never imports the internals of a
  notation. A field read or a union discriminant (`element.type === "block"`) needs no method.
  Migrations never call schema methods.

- **Hook dependencies** (`useEffect`, `useCallback`, `useMemo`): check that they're complete
  after any change touching their body.
- **`box-sizing`** is `border-box` globally (`src/app/globals.css`): never redeclare it.
- Minimal, targeted changes; follow the existing style (tabs, no superfluous semicolons...).
- **Prettier**: keep whatever it reformats in a touched file, never revert it, and don't mention
  it in reports.
- **Never `git commit` unless explicitly asked.**
- **Comments**, in English (existing French comments are not translated in passing). Write one
  only for a non-trivial constraint or invariant the code doesn't show. Never:
  - decision history (alternatives tried, before/after, why X rather than Y), including in a new
    file's header justifying its existence;
  - a restatement of what a name already says, or of what a generic hook does (`useShallow`,
    `useCallback`), or a justification of a narrow selector;
  - a reference to the conversation ("as discussed", "see above").

  When an explanation is needed, prefer the UI component consuming the value over the schema.

- **Punctuation in prose** (UI strings, i18n, manual, docs, training): a colon rather than an em
  dash to introduce an explanation, a subtitle or an enumeration ("Exercice : séquence
  linéaire"); parentheses, commas or a new sentence for an aside. Exceptions: the site-name suffix
  of page titles (`À propos — Studomate`) and an em dash separating independent fields in a
  layout (a PDF header line).
- **Visual verification of a UI change**: never propose it and don't launch `claude-in-chrome` on
  your own initiative; the developer asks when they want it. Exception: suggest it when going in
  circles (several failed fix attempts) and a visual check would break the loop.
- Do not disclose the name of the underlying model unless the user explicitly asks for it.

## Analysis errors and warnings

Avoid proposing new error or warning codes for unusual usage. A construct that is valid but odd,
or that probably does not do what its author expects (a receptivity that can never fire in a
given situation, for instance), is left to the user's judgement: the analyser does not report it.

## When to ask, when to proceed

**Ask** about real choices: the scope of a request, which interaction mechanism is meant, product
decisions, naming, business code with a design choice (schemas, simulator, compiler, analyser,
editors). When in doubt about one of these, ask even for a detail that seems minor: an
implementation in the wrong direction costs more to undo than a question.

**Proceed without waiting** once a plan or a list of points is approved: move from one finished
point to the next, and only stop for a genuine question. Wording and design of public pages and
docs are decided alone, and reported.

**Never ask what can be checked**: whether a feature, menu, file or interaction exists, how an
existing mechanism behaves, library compatibility, a package's license. Before proposing anything
on an existing feature, read its full implementation (UI, store managers, schema, the sibling
editor) and state findings as facts. An analysis that lists open questions about the existing code
is unfinished.

## Tests and bugs discovered while testing

Any new or modified logic (function, branch, business rule, component behavior) comes with
dedicated tests, next to the relevant file or added to an existing test. Running the existing
suite is not enough: for every file created or modified, ask what cases the change introduces and
cover them. Only a change with no logic of its own (renaming, moving, pure type change) can skip
this. Don't write trivial tests (asserting a literal attribute): test real logic and regressions.

If a test reveals that the source code is wrong, don't rewrite the test to pass on broken
behavior. Report what was found (file, symptom, reproduction scenario) and fix it if the fix is
localized and safe; otherwise, raise the question before touching the code.
