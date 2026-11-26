# CLAUDE.md

Instructions for any AI assistant working on this repository.

## The project

**Studomate** is a learning tool for teaching, designing, and simulating automation
logic, currently covering GRAFCET, Ladder, and animated HMI, with variables shared
across all three. See `README.md` for the full presentation.

### Project scale — keep optimizations proportionate

The projects handled here are small: grafcets with a few dozen elements, a handful of
programs, a few dozen variables, a handful of projects in `localStorage`. An O(n²) operation
at these sizes is a few thousand operations — imperceptible.

Do not propose (or implement on the strength of an audit suggestion alone) caching
mechanisms invalidated by hash/mutation counter, cross-pass memoization, dedup of recomputation
between "Analyze" and "Simulate", etc.: the gain is nil at this scale and the cost is an
invalidation state machine that becomes a source of subtle bugs. Optimizations that pay off
**per simulation cycle** (PLC loop) or **per keystroke** (editing) can be justified; those that
pay off **once per explicit user action** (opening a project, running an analysis, entering
simulation, exporting) are almost never justified. When in doubt, measure before adding
complexity.

**Compiling the expression AST into JS closures / resolving identifiers by slot**: ruled out.
The gain (3–10× on expression evaluation cost, a standard rule-engine technique) is
imperceptible at this scale — once per-cycle allocations are eliminated (the PLC's
`Environment` is built once, `EvaluatorVisitor` is reused across routines), only a little CPU
remains on very small ASTs. The cost is real: the AST would stop being a neutral data-IR
(shared by the simplifier, the replacer, the finder, the semantic analyser and the evaluator;
serializable, inspectable, freezable in dev) and become a function graph tied to the JS
runtime. **Only worth revisiting** on a _measured_ simulation performance problem (a PLC with a
very short scan on a large project): start with slot resolution (separable, doesn't couple to
JS) before considering closures.

## Architecture, in brief

```
src/schemas/           domain model (Grafcet, Project, Variable, commands...)
src/hardware/           static descriptors of hardware models (pins, capabilities, limits) + registry,
                        and the Arduino serial link (remote I/O protocol, STK500 flasher)
src/expression-language/  expression language (AND/OR/NOT, FR/EN dialects) — neutral
                        module with no dependencies; used by both the compiler and editing
src/project-analyser/  project analysis (business rules, never throws: collects issues)
src/project-pre-compiler/  lexes/parses/analyses/simplifies expressions once and for all
src/project-compiler/  produces the executable program (PLCRoutine[]) from the pre-compiled form
src/simulator/          expression-language lexer/parser/interpreter + PLC engine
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
has a `dialect` (FR/EN) that travels with it — this is not a UI preference, it's a property of
the expressions it contains.

The interface languages are `LOCALES` (`src/i18n/config.ts`: `fr`, `en`, `es`), distinct from the
two dialects. Only French has its own expression keywords: every other locale suggests the EN
dialect and the English template mnemonics (`defaultDialectForLocale`, `localizeProject`). Never
branch on `locale === "en"` to mean "not French": iterate over `LOCALES`, or test
`locale === "fr"`. A figure whose text is translated has one variant per non-French locale
(`name-en.svg`, `name-es.svg`) next to the French `name.svg`; a figure without translatable text
has none.

`src/bridge/` only contains mappers where the UI is one of the two ends (domain/analysis ↔
UI). A mapper between two internal layers stays in the layer concerned — `PlcVariablesMapper`
(environment ↔ PLC) lives in `src/simulator/`, and `SchemaVariablesMapper` (schema →
environment) in `src/project-analyser/`.

### Accounts & cloud storage

`src/persistence/repositories/` provides three implementations of `ProjectRepository`:
`local-storage` (default, browser-local storage), `supabase` (cloud: `projects` table + RLS),
`hybrid` (switches local/cloud based on authentication). Auth (Supabase, `src/ui/stores/auth/`)
handles sign-up, sign-in, anonymous accounts (username + password), password reset. Sharing a
project goes through a URL token (`ShareableProjectRepository`, `?shareToken=` handled in
`src/ui/stores/project/url/project-url.ts`). Error monitoring is wired via Sentry
(`sentry.{client,server,edge}.config.ts` at the root).

Supabase **email confirmation is disabled** in production: `signUp` returns a session right away.
Anonymous accounts depend on it (their address, `pseudo@user.studomate.com`, is not a real
mailbox and could never be confirmed), so the auth store does not handle a sign-up that comes back
without a session.

This layer is consumed by the UI; it never leaks into the domain (`src/schemas/`).
Environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` for cloud,
`NEXT_PUBLIC_SENTRY_DSN` for monitoring. Without them, the app stays local-only.

### Project store environment and embedded block

`createProjectStore(env)` (`src/ui/stores/project/project.store.ts`) reaches the outside world
(repository, URL, storage, analytics, toasts, board, 3D scene host, clipboard) only through a
`ProjectStoreEnvironment` (`src/ui/stores/project/environment/`). `/app` passes
`createAppProjectStoreEnvironment()` (the only module that imports Supabase, the auth store and the
browser storage); an embedded block passes `createEmbeddedProjectStoreEnvironment({ locale })`, which
has no `persistence`: reaching a save, draft, share or repository path then throws explicitly. A new
side effect in a manager goes through `env` too, never a direct import of `trackEvent`, `toast`,
`localStorage` or the URL helpers. `project.store.imports.test.ts` fails if the store module starts
loading Supabase, the data grid or three.js: keep page constants in `pages-data.ts` and the editors'
node types as `import type` in the stores.

"Can the project be modified" is answered by `stores/project/editability.ts`, in two levels:
`canEditProject(state)` (hook `useCanEditProject()`) is design mode **and** the `editingEnabled`
flag, whatever the page: use it for what acts on the project itself (explorer, menus, project
name and properties). `canEditActivePage(state)` (hook `useCanEditActivePage()`) adds that the
active page is not locked: use it for what edits the content of that page (commands, toolbars,
in-place editors). Keep `state.mode` for what depends on the simulation itself. The clipboard
belongs to each store (`state.clipboard`), and what the surrounding interface can offer (PDF
export, cross-references, board) is read from `state.capabilities`.

`EmbeddedApp` (`src/ui/components/embedded/`) shows a `Project` with its editors inside a page, in
memory only (copy of the project, nothing saved, `onDirtyChange`/`warnOnLeave` for the host). It
brings full messages and Three.js/data-grid views, so a consumer must load it with `next/dynamic`
and run `npm run build` after changing how it is imported.

### PDF export

`src/ui/pdf/drawing/` draws each program (grafcet, ladder) **directly from the schema** into an
IR of primitives (`DrawOp[]` → `Scene`, defined in `src/ui/lib/drawing/`), without mounting React
Flow. Two backends in `src/ui/lib/drawing/backends/`: `jspdf-backend.ts` (vector primitives via
jsPDF, used by `JsPdfExporter.drawSection`) and `svg-backend.ts` (`<svg>` string, for test
snapshots).
`usePdfExport` assembles the scenes; `JsPdfExporter` adds a cover page and titles. Rendering is
vector-based and synchronous — no rasterization, no editor capture.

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
--noEmit`/`npm run lint`/the full `npm test` suite after every small step — that slows things
down unnecessarily. Run them at the end of the task (or suggest running them along the way if
a step is genuinely risky). Exception: a change touching a very large number of files (import
renaming, etc.) justifies an immediate full pass. Mid-task, only run tests created by or
affected by the change in progress (`npx jest path/to/file.test.ts`), never the whole suite.

**`npm run build`: don't run it as a routine verification step.** `tsc --noEmit` + `lint` +
targeted tests already cover type-safety and correctness; a full production build is expensive
and mostly redundant with those. Reach for it only when a change plausibly breaks the build in a
way the others can't catch (new/changed Server Component ↔ Client Component prop boundaries,
new routes/dynamic segments, config changes to `next.config`, env vars, etc.) — otherwise a
broken build surfaces at deployment, which is an acceptable place to catch it.

## Versions

Node **≥ 20** (`engines` in `package.json`, enforced in CI on Node 22).

| Package                                                      | Version                   | Role                                                                                                                |
| ------------------------------------------------------------ | ------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `next`                                                       | 15.5.2                    | Framework (App Router, Turbopack)                                                                                   |
| `react` / `react-dom`                                        | 19.1.0                    | UI                                                                                                                  |
| `typescript`                                                 | ^5                        | Language                                                                                                            |
| `@mui/material`                                              | ^7.3.2                    | UI components                                                                                                       |
| `@mui/icons-material`                                        | ^7.3.2                    | Icons                                                                                                               |
| `@mui/x-data-grid`                                           | ^8.27.1                   | Tables (variables, watch tables)                                                                                    |
| `@mui/x-tree-view`                                           | ^8.14.0                   | Trees (explorer)                                                                                                    |
| `@emotion/react` / `@emotion/styled`                         | ^11.14.0 / ^11.14.1       | MUI's CSS-in-JS engine                                                                                              |
| `@xyflow/react`                                              | ^12.8.4                   | Graphical editor (React Flow) — GRAFCET and Ladder                                                                  |
| `zustand`                                                    | ^5.0.11                   | State (stores created via `createStore`, not the `create` hook — see `src/ui/stores/*/[project\|grafcet].store.ts`) |
| `date-fns`                                                   | ^4.1.0                    | Dates                                                                                                               |
| `mitt`                                                       | ^3.0.1                    | Event bus (grafcet context menus)                                                                                   |
| `nanoid`                                                     | ^5.1.16                   | Short identifiers — always via `createRandomId()` (`src/ids.ts`), never `nanoid` directly                           |
| `jspdf`                                                      | ^4.2.1                    | PDF export (project: cover page + programs)                                                                         |
| `@dnd-kit/core` / `@dnd-kit/sortable` / `@dnd-kit/utilities` | ^6.3.1 / ^10.0.0 / ^3.2.2 | Reordering Ladder sections                                                                                          |
| `react-toastify`                                             | ^11.0.5                   | Notifications                                                                                                       |
| `nextjs-toploader`                                           | ^3.9.17                   | Navigation progress bar                                                                                             |
| `@supabase/supabase-js`                                      | ^2.112.3                  | Auth + cloud project storage (`src/persistence/repositories/supabase*`)                                             |
| `@sentry/nextjs`                                             | ^8                        | Error monitoring (`sentry.{client,server,edge}.config.ts` at the root)                                              |

Dev/CI: `eslint` ^9 + `eslint-config-next` 15.5.2, `jest` ^30.2.0 + `ts-jest` ^29.4.6.

Always check `package.json` before quoting a version: this table goes stale at the first
`npm update`.

## Repository conventions

- **Imports**: alias `@/...` for anything in `src/`, `@tests/...` for `tests/`. A relative
  import going up only one level (`../sibling`) is acceptable; beyond that, `no-restricted-imports`
  (ESLint) rejects it — use the alias.
- **No `index.ts` re-export files** (barrel files). `src/persistence/migrations/schema/index.ts`
  and `src/persistence/migrations/local-storage/index.ts` are not exceptions to this rule:
  they contain migration-chaining logic, not a re-export.
- **`*.d.ts` files**: `src/types/` only contains `declare module` shims for untyped third-party
  packages (e.g. `file-system-access.d.ts`). Any other `.d.ts` is an ordinary type file
  co-located with the module or feature it describes (`src/ui/lib/context-menu/context-menu.d.ts`,
  `src/schemas/grafcet/shared-types.d.ts`...) — not a candidate for `src/types/`.
- **`export default` assumed** for the main class/value of a file (schemas, commands,
  mappers, repositories, analysers...). This convention is in place across the whole repo: one
  file = one main entity exported by default, with secondary types/constants as named exports.
  Don't introduce a named export for the main entity of a new file of this kind.
- **Tests**: co-located next to the file under test (`fileName.test.ts`), not in a separate
  folder — except for `tests/integration/` (end-to-end tests of the analysis → compilation →
  simulation pipeline) and `tests/utils/` (factories and utilities shared between tests,
  importable via `@tests/utils/...`).
  When the file under test is very long and a single test file would be just as long, the
  tests may be split into sub-files. Each one starts with the base name of the tested file,
  followed by the theme: `project.schema.copy.test.ts`, `project.schema.hmi.test.ts` (as
  `VariablesTable.toolbar.test.tsx` already does). A sub-file only tests the file whose name
  it carries.
- **Test environment**: the global `testEnvironment` is `node` (`jest.config.js`). Any test file
  that touches the DOM — `@testing-library/react`, `@testing-library/dom`, `renderHook`,
  `react-dom`, or direct access to `document`/`window` — must declare `/** @jest-environment jsdom */`
  at the top of the file, or it will fail (`document is not defined`) or, worse, test the wrong
  thing.
- **Platform detection**: prefer `navigator.userAgentData.platform` with a fallback to
  `navigator.userAgent`, never `navigator.platform` (deprecated) — see `src/ui/lib/platform.ts`.
- **`localStorage` keys**: every key is read and written by a `*.storage.ts` module of
  `src/persistence/` (built on `safe-local-storage.ts`), never directly from a component, a store
  or a store environment. Keys are named `studomate_xxx`. Since `src/persistence/` never
  depends on `src/ui/`, a value typed by a UI enum is stored as a string and checked against the
  enum by the caller.
  `sessionStorage` follows the same rule. The only exception is `LocalStorageProjectRepository`
  (with `migrations/local-storage/keys.ts`): it is the storage of the projects themselves.
- **Modals**: their visibility lives in the relevant zustand store (`openModalVisible`,
  `exportModalVisible`, ...) when its state is shared between components or when it must be
  openable from several places (keyboard shortcuts, menus, ...). A modal that opens and closes
  itself, with nothing else able to drive it, keeps its visibility in local React state.
- **Business rules on the schema live with the schema**: when code checks or derives something
  from a schema entity's structure (a ladder is empty, a program is executed, a page is the main
  one, a step has a number, a variable is read-only...), write that rule once, as a named method,
  and call it everywhere. Before writing such a check, look for an existing method or helper that
  already expresses it, and reuse it rather than re-deriving it from the fields. Placement:
  - a **method of the class** (`Ladder.isEmpty()`, `Project.getMainHmiPage()`) when the rule only
    involves the object and its children and is intrinsic to the concept;
  - a **helper next to it** (`src/schemas/<entity>/helpers/`, static and taking the data) when
    callers hold plain data rather than class instances (React Flow nodes, raw JSON) or when the
    rule spans several entities;
  - a **`src/ui/utils/<editor>/` function** when it's editing geometry (grid footprints,
    collisions), not a domain rule.
    `Project` only holds what belongs to the collection itself (the single Main, a mnemonic
    unique across the project, renaming everywhere): a question about a program's content (its blocks,
    whether it can be called) is a method of that program, and an abstract one on `Program`
    when `Project` must ask it without knowing the program's type (`claimsMnemonic`,
    `renameVariableReferences`). `Project` never imports the internals of a notation.
    A simple field read or a TypeScript union discriminant (`element.type === "block"`) is not a
    rule and needs no method. Migrations never call schema methods: they work on raw data frozen
    at their version.
- **Hook dependencies** (`useEffect`, `useCallback`, `useMemo`): check that they're complete
  after any change touching their body.
- **`box-sizing`**: already set to `border-box` globally for all elements
  (`src/app/globals.css`, `*` selector) — never redeclare it in an `sx` prop or component style.
- Minimal, targeted changes; follow the existing style (tabs, no trailing superfluous
  semicolons, etc. — see neighboring files).
- **Prettier reformatting**: when running prettier on a file reformats parts of it beyond the
  change at hand, keep the result and never restore the file (`git checkout`, manual revert).
  The developer accepts that noise.
- **Never `git commit` unless explicitly asked.** Leave changes staged/unstaged for the
  developer to review and commit themselves.
- **Comments**: never document decision history (alternatives tried, "before/after",
  justification for a choice already made) — that belongs in the conversation or the commit
  message, not the code, and it rots at the first refactor. A comment is only worth writing if
  it documents a non-trivial constraint or invariant that the code alone doesn't show. No
  comment that restates what a well-chosen variable/function name already says — if the code
  reads on its own, a comment next to it is noise, not documentation. When in doubt, prefer the
  UI component consuming the value (where the "why" has visual context) over the schema/domain
  (often too generic to justify a local explanation). In particular, never explain at the call
  site what a generic hook does (e.g. `useShallow`, `useCallback`) — its behavior is known to
  anyone who knows the library, it's not a business rule of this file. A comment there is only
  justified for a business rule specific to the file (why THIS selector needs this protection
  here). Never refer back with things like "see the original conversation"/"see above"/"as
  discussed": the comment must be understandable on its own, without access to the conversation
  history that produced the code — write the constraint or invariant directly, not a reference
  to an external discussion. Recurring case to watch for: a file/component header comment must
  never justify its existence by contrasting with an alternative not taken ("rather than
  shrinking the actual component", "instead of X", "we could have done Y but..."). This risk is
  strongest when creating a new file, where the instinct is to justify why this file exists
  rather than letting it speak for itself. Describe only what the code does, never why it
  exists relative to another option — even when phrased positively.
- **Punctuation in prose**: prefer a colon (`:`) over an em dash (`—`) to introduce an
  explanation, a subtitle or an enumeration ("Exercice : séquence linéaire", not "Exercice —
  séquence linéaire"). For an aside, prefer parentheses, commas or a new sentence. This applies
  above all to text meant to be read: UI strings and i18n files, manuals, docs, training
  content. Do not sprinkle em dashes as a default separator. Exception: the site-name suffix of
  page titles stays an em dash (`À propos — Studomate`, `About — Studomate`); keep it as is. The
  rule covers prose, not layout: an em dash used as a visual separator between independent fields
  (a PDF header or footer line such as "Auteur : X — Exporté le …") is not punctuation in a
  sentence and stays.
- **User manual content**: every addition to the manual (`manual.json`, in every locale) is weighed
  for its relevance at that exact place before it is written, including when a code change
  seems to "complete" an existing section. Information that helps the user find something,
  understand what they see, or avoid a surprise belongs there, even when it describes something
  the application does on its own. Leave out what only adds noise: the same content repeated in
  several places (write it once and refer to it), generic interface behaviour that explains
  itself (closing a tab, zoom buttons, a confirmation dialog's own text), and precise visual
  details (icons, tooltips, colours) that do not help the user and go stale at the first
  interface change.
- **Comment/JSDoc language**: English. Existing French comments do not need to be translated
  in passing when a file is touched for an unrelated reason (avoid needless churn); write all
  new comments in English going forward.
- **Visual verification of a UI change**: never propose or ask to visually verify in the
  browser after a UI change, and don't launch the browser extension (`claude-in-chrome`) on
  your own initiative. It's up to the user to ask for it if they want. Exception: suggest
  `claude-in-chrome` when going in circles (e.g. several failed attempts at fixing a bug) and a
  visual check would help break out of the loop.

## Public pages and SEO

Public pages are the indexable, localized pages under `src/app/[locale]/` (landing, about,
user manual, training, legal pages...) and the components they render
(`src/ui/components/public-pages/`, manual and training content). `/app` is not one. Any change
to a public page, its content or its i18n messages (`public.json`, manual, training) gets
particular attention to SEO, and the end-of-task report says what was checked:

- **Metadata**: every page goes through `pageMetadata` / `createGenerateMetadata`
  (`src/app/metadata.ts`), which sets title, description, `canonical`, `hreflang` and Open
  Graph. Title and description are specific to the page, in every locale, and stay within
  reasonable lengths (title around 60 characters before the site suffix, description around
  150–160).
- **Indexing**: a new route is reachable from the sitemap (`src/app/sitemap.ts`) and allowed
  by `robots.ts`; a removed or renamed route doesn't leave dead internal links behind.
- **Locale parity**: every locale (FR, EN, ES) carries the same content, translated slugs come from
  `routing.pathnames`, and internal links go through the localized `Link` / `PublicLink`.
- **Structure**: one `h1` per page, headings in order without skipped levels, meaningful link
  text, an `alt` on every informative image (`alt=""` only for decorative ones).
- **Rendered content**: text meant to be indexed is rendered on the server. Never put it only
  inside a client-only, lazy or WebGL component (3D illustrations, videos), which crawlers may
  not run.
- **Structured data**: the JSON-LD (`src/app/[locale]/*JsonLd.ts`) stays consistent with the
  visible content when that content changes (FAQ, organization, offers...).
- **Performance**: the public pages' Core Web Vitals count for ranking. No heavy client
  JavaScript loaded eagerly above the fold (three.js, data grids...), images sized and in a
  modern format, no layout shift from content appearing late.

## Analysis errors and warnings

Avoid proposing new error or warning codes for unusual usage. A construct that is valid but odd,
or that probably does not do what its author expects (a receptivity that can never fire in a
given situation, for instance), is left to the user's judgement: the analyser does not report it.

## Schema changes and migrations

Two independent versioning levels:

- **Project shape** (`schemaVersion`, carried by the project, shared across all storage
  backends) — migrations in `src/persistence/migrations/schema/`.
- **`localStorage` layout** (which keys, how projects are arranged there — specific to local
  storage) — migrations in `src/persistence/migrations/local-storage/`, version in the
  `studomate_local_storage_version` key (missing = v0).

### Project shape migration (`migrations/schema/`)

Any change to `src/schemas/` that changes the shape of persisted data (adding/removing/
renaming a field, structural change...) must come with a migration. Before creating one, ask
the developer whether to modify the latest existing migration (e.g. if it hasn't been deployed
to production yet) or create a new version.

**Naming and registration** (bump from vN to vN+1):

- File `src/persistence/migrations/schema/vN-to-vN+1.ts` (kebab-case, `to`) — e.g. `v0-to-v1.ts`,
  `v1-to-v2.ts`. Co-located test `vN-to-vN+1.test.ts`.
- `export default` a `const vNToVN+1: ProjectMigration` (camelCase of the file name) carrying
  `from` (the starting version — `UNVERSIONED` for v0), a `description` in English, and
  `migrate` which operates on the raw shape and sets `schemaVersion: N+1`.
- Register in `src/persistence/migrations/schema/index.ts`: import the migration and append it
  **at the end** of the `MIGRATIONS` array (migrations run in order).
- Bump `PROJECT_SCHEMA_VERSION` in `src/schemas/project/project.schema.ts`.

### `localStorage` layout migration (`migrations/local-storage/`)

Needed when changing **how** local storage arranges projects (keys, index...), not their
shape. A migration operates directly on `localStorage` and must leave the old layout readable
until the new version is set (quota interruption). `LayoutMigration` (`from`, a `description`
in English, `migrate: () => void`), file `vN-to-vN+1.ts` + test, registered at the end of
`LAYOUT_MIGRATIONS` in `local-storage/index.ts`, and bump `CURRENT_LAYOUT_VERSION` in
`local-storage/keys.ts`. `ensureLocalStorageLayout()` applies the chain on the first operation
of `LocalStorageProjectRepository`.

## 3D scene versioning (`src/3d-scenes/<scene>/vN/`)

A project pins the scene it was created with: `Scene3d` carries `sceneId` and `sceneVersion`,
and the registry (`scene.registry.ts`) resolves a scene by `(id, version)`. A teacher who starts
an assignment must never see the scene change the next day.

- Each scene lives in `src/3d-scenes/<scene>/vN/` (descriptor, model, interpolation, tests) and
  its rendering in `src/ui/components/3d-scene/<scene>/vN/`. `SceneDescriptor.version` matches
  the folder. The descriptor carries `imageUrl`, the screenshot shown in the "New project" modal
  and in the scene chooser (`public/images/scenes-3d/`); a registry test checks that the file exists.
- **A new version is the exception, not the rule.** Create one only when the scene changes
  substantially: a visual overhaul, or a change of behaviour (physics, a point added/removed/
  renamed, a different state shape) that would make a project built on the old one behave
  differently. Small corrections (a colour, a misplaced object, a threshold slightly off, a
  typo) never justify a new version: they are made in place, in every version they affect.
- **Once a version has been deployed, its behaviour is frozen**: model, points, thresholds, state
  shape. A substantial change is a new `v(N+1)` folder, registered **next to** the previous one
  in `SCENES` and in `SCENE_VIEWS` (`scene-views.ts`, key `sceneKey(id, N+1)`). Never rewrite
  the behaviour of a released `vN` in place.
- **A bug fix on a scene must be checked against every version of that scene**, not only the
  latest: a student on `v1` has to get the same fix as a teacher on `v2`. Apply it to each
  affected `vN` and cover it with a test in each.
- The configuration page offers a version selector next to the scene selector, so that a student
  can use exactly the version of their teacher. A new scene or template starts on the latest
  version (`listScenes()` returns the latest of each scene); existing projects keep theirs. A
  version unknown to the build is reported by the analyser (`SCENE3D_UNKNOWN`).
- A version that has not been deployed yet can still be edited in place: ask the developer
  whether the current version has been deployed before deciding between editing it and creating
  the next one.

## Firmware version (`firmwares/arduino/uno-r3/`)

A board reporting a firmware older than `SHIPPED_FIRMWARE_VERSION`
(`src/hardware/arduino/remote-io/firmware-version.ts`) is offered an update when it is linked.
Any change to the firmware (sketch, VM core in `firmwares/vm/`, protocol commands) must reach the
boards, so before touching the version, **ask the developer whether the current version has
already been deployed**: if so, increment it; if not, stay on the current one (a board already
flashed with a development build of that same version is not offered the update, which the
developer handles by hand).

Bumping means changing together `FIRMWARE_VERSION` in the sketch and `SHIPPED_FIRMWARE_VERSION`,
then rebuilding the precompiled hex with `firmwares/arduino/build-uno-r3.sh` (a test checks that
all three agree). After **any** firmware change, rebuild the hex even when the version stays the
same.

## Application version and "what's new" (`APP_VERSION`, `WHATS_NEW_VERSION`)

Two versions, format `vX.Y.Z`:

- `APP_VERSION` (`src/app-info.ts`): the release, shown in the startup footer. Bumped by every
  release, including those with no news to announce.
- `WHATS_NEW_VERSION` (`src/whats-new/whats-new-slides.ts`): the last release that came with
  news, the one the carousel's slides belong to. It never exceeds `APP_VERSION` (a test checks it).

Both are recorded in `localStorage`: `studomate_whats_new_version`
(`src/persistence/whats-new-version.storage.ts`) holds the last `WHATS_NEW_VERSION` seen, and
`studomate_app_version` (`src/persistence/app-version.storage.ts`) the last `APP_VERSION` opened.
On any route (`/app` and the public pages), `WhatsNew` (`src/ui/components/whats-new/`) first brings
the `localStorage` layout up to date (`hasProjects()` does not migrate), records `APP_VERSION`, then
compares `WHATS_NEW_VERSION` with the stored one: no stored version, it is written silently, unless
local projects already exist (`LocalStorageProjectRepository.hasProjects()`), in which case the
carousel is shown; same version, nothing happens; different version, it is updated and the
`WhatsNewModal` carousel is shown. A downgrade is not handled specially. A fresh browser (no
version key, no project) is detected **before** the layout migration and only gets both versions
written silently: the `v1-to-v2` layout migration stamps frozen older versions, which would
otherwise pass for news on the very first visit.

The modal's visibility lives in `whatsNewStore` (`src/ui/stores/whats-new/`): the version shown in
the startup footer and the Help menu's "Nouveautés" entry reopen it at any time.

The carousel presents **the current version's news only** (no cumulative history). Its slides are
declared by id in `src/whats-new/whats-new-slides.ts`, with a `title` and a `body` under
`whatsNew.slides.<id>` in every locale (`whatsNew.json`).

Any **notable new feature** (not a minor bug fix or a small interface tweak) must come with a
"what's new" slide, so before touching the version, **ask the developer whether the current
`WHATS_NEW_VERSION` has already been deployed**:

- if not, stay on the current version and add the slide(s) to it;
- if so, the developer chooses the new number: **never guess or increment it yourself**. Then
  replace the slides with those of the new version and set `WHATS_NEW_VERSION` and `APP_VERSION`
  to it.

A release with no notable feature only changes `APP_VERSION`: the slides and `WHATS_NEW_VERSION`
stay, and browsers that already saw the carousel are not shown it again.

## Expression parsing cache (`parseExpressionCached`)

The analyser and the pre-compiler lex/parse each expression via
`parseExpressionCached(expression, dialect)` (`src/expression-language/parse-expression-cached.ts`),
which memoizes `{ tokens, ast }` per (expression, dialect) pair. **The returned AST is shared
across all callers.**

Invariant to preserve: **no code may mutate an AST node in place** (`node.x = ...`,
`Object.assign(node, ...)`, `node.trueBranch.push(...)`, etc.). All visitors that transform a
tree (`SimplifierVisitor`, `ReplacerVisitor`...) rebuild a new one (`{ ...node, left: ... }` /
builders) and never touch the input — any new visitor or analyser must do the same. Outside
production, the cached AST is recursively frozen (`Object.freeze`), so an accidental mutation
throws a `TypeError` immediately in dev/test; don't work around this freeze (no defensive
`structuredClone` at the call site — fix the offending consumer to be pure instead).

A visitor or pass that genuinely needs a mutable tree must start from an explicit
`new Lexer(dialect).tokenize(...)` / `new Parser(...).parse()`, outside the cache.

## Project templates (`src/templates/`)

Templates are pre-configured projects offered when creating a new project (variables, HMI
pages, widgets). Each template lives in `src/templates/xxx.template.ts` and is registered in
`src/templates/index.ts`.

**Maintenance:** templates do not go through the migration pipeline. If
`PROJECT_SCHEMA_VERSION` is bumped following a schema change, check that the data produced by
each `createXxxProject()` function conforms to the new schema and update it if needed. Don't
forget to test creating a project from each template after a migration.

## Ambiguity in a request

When in doubt about exactly what the user is asking for (which interaction mechanism is meant,
the exact scope, etc.), ask for clarification rather than guessing and implementing — even for
a detail that seems minor. An implementation in the wrong direction costs more to undo than a
question asked upfront.

**Verifiable facts**: never ask the user a question whose answer you can obtain yourself
(library compatibility with the installed React/Next versions, whether a menu/file/component
exists, an npm package's license or peer dependencies...). Run the check (`npm view`, grep,
reading the code) and report the result. Questions are reserved for real choices (scope,
product decisions, naming).

**Never ask a question whose answer can be found in the code.** This includes the existence or
absence of a feature or interaction ("is there a click-to-place mode on the toolbar?"), how an
existing mechanism behaves, and what a component does. Before writing "I don't know whether X"
or "I only found Y" in an analysis, search the code until the answer is settled, then state it
as a fact. An analysis that lists open questions about the existing code is unfinished.

## Tests and bugs discovered while testing

Any new or modified logic (function, branch, business rule, component behavior) must come with
dedicated tests — created next to the relevant file (`fileName.test.ts`) or added to an
existing test. Running the existing suite is not enough: for every file created or modified,
explicitly ask what cases this change introduces and cover them. Only a change with no logic of
its own (renaming, moving, pure type change) can skip this.

If a test written to verify a behavior reveals that the source code is wrong, don't rewrite the
test to "pass" on broken behavior. Clearly report what was found (file, symptom, reproduction
scenario) and fix it if the fix is localized and safe; otherwise, raise the question before
touching the code.

## Do not disclose the name of the underlying model unless the user explicitly asks for it.
