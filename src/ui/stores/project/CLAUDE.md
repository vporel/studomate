# Project store

## Environment

`createProjectStore(env)` (`project.store.ts`) reaches the outside world (repository, URL, storage,
analytics, toasts, board, 3D scene host, clipboard) only through a `ProjectStoreEnvironment`
(`environment/`). `/app` passes `createAppProjectStoreEnvironment()` (the only module that imports
Supabase, the auth store and the browser storage); an embedded block passes
`createEmbeddedProjectStoreEnvironment({ locale })`, which has no `persistence`: reaching a save,
draft, share or repository path then throws explicitly. A new side effect in a manager goes
through `env` too, never a direct import of `trackEvent`, `toast`, a storage module or the URL
helpers. `project.store.imports.test.ts` fails if the store module starts loading Supabase, the
data grid or three.js: keep page constants in `pages-data.ts` and the editors' node types as
`import type` in the stores.

## Editability

"Can the project be modified" is answered by `editability.ts`, in two levels:
`canEditProject(state)` (hook `useCanEditProject()`) is design mode **and** the `editingEnabled`
flag, whatever the page: use it for what acts on the project itself (explorer, menus, project name
and properties). `canEditActivePage(state)` (hook `useCanEditActivePage()`) adds that the active
page is not locked: use it for what edits the content of that page (commands, toolbars, in-place
editors). Keep `state.mode` for what depends on the simulation itself. The clipboard belongs to
each store (`state.clipboard`), and what the surrounding interface can offer (PDF export,
cross-references, board) is read from `state.capabilities`.

## Embedded block

`EmbeddedApp` (`src/ui/components/embedded/`) shows a `Project` with its editors inside a page, in
memory only (copy of the project, nothing saved, `onDirtyChange`/`warnOnLeave` for the host). It
brings full messages and Three.js/data-grid views, so a consumer loads it with `next/dynamic` and
runs `npm run build` after changing how it is imported.
