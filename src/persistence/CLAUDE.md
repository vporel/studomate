# Persistence

`src/persistence/` never depends on `src/ui/` and never leaks into the domain (`src/schemas/`).

## Accounts & cloud storage

`repositories/` provides three implementations of `ProjectRepository`: `local-storage` (default,
browser-local storage), `supabase` (cloud: `projects` table + RLS), `hybrid` (switches local/cloud
based on authentication). Auth (Supabase, `src/ui/stores/auth/`) handles sign-up, sign-in,
anonymous accounts (username + password), password reset. Sharing a project goes through a URL
token (`ShareableProjectRepository`, `?shareToken=` handled in
`src/ui/stores/project/url/project-url.ts`). Error monitoring is wired via Sentry
(`sentry.{client,server,edge}.config.ts` at the root).

Supabase **email confirmation is disabled** in production: `signUp` returns a session right away.
Anonymous accounts depend on it (their address, `pseudo@user.studomate.com`, is not a real
mailbox and could never be confirmed), so the auth store does not handle a sign-up that comes back
without a session.

Environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` for cloud,
`NEXT_PUBLIC_SENTRY_DSN` for monitoring. Without them, the app stays local-only.

## Browser storage keys

Every `localStorage` and `sessionStorage` key is read and written by a `*.storage.ts` module of
this folder, built on `safe-local-storage.ts` (ESLint rejects direct access elsewhere, tests
excepted). Keys are named `studomate_xxx`. A value typed by a UI enum is stored as a string and
checked against the enum by the caller. `LocalStorageProjectRepository` (with
`migrations/local-storage/keys.ts`) stores the projects themselves.

## Migrations

Two independent versioning levels:

- **Project shape** (`schemaVersion`, carried by the project, shared across all storage
  backends): migrations in `migrations/schema/`.
- **`localStorage` layout** (which keys, how projects are arranged there, specific to local
  storage): migrations in `migrations/local-storage/`, version in the
  `studomate_local_storage_version` key (missing = v0).

Whether to edit the latest migration or create a new one follows the "Versioned artifacts" rule of
the root `CLAUDE.md`.

### Project shape migration (`migrations/schema/`)

Any change to `src/schemas/` that changes the shape of persisted data (adding/removing/renaming a
field, structural change...) comes with a migration. Bump from vN to vN+1:

- File `migrations/schema/vN-to-vN+1.ts` (kebab-case, `to`), co-located test
  `vN-to-vN+1.test.ts`.
- `export default` a `const vNToVN+1: ProjectMigration` (camelCase of the file name) carrying
  `from` (the starting version, `UNVERSIONED` for v0), a `description` in English, and `migrate`,
  which operates on the raw shape and sets `schemaVersion: N+1`. It never calls schema methods.
- Register it **at the end** of the `MIGRATIONS` array in `migrations/schema/index.ts`
  (migrations run in order).
- Bump `PROJECT_SCHEMA_VERSION` in `src/schemas/project/project.schema.ts`, then check the
  templates (`src/templates/CLAUDE.md`).

### `localStorage` layout migration (`migrations/local-storage/`)

Needed when changing **how** local storage arranges projects (keys, index...), not their shape. A
migration operates directly on `localStorage` and must leave the old layout readable until the new
version is set (quota interruption). `LayoutMigration` (`from`, a `description` in English,
`migrate: () => void`), file `vN-to-vN+1.ts` + test, registered at the end of `LAYOUT_MIGRATIONS`
in `local-storage/index.ts`, and bump `CURRENT_LAYOUT_VERSION` in `local-storage/keys.ts`.
`ensureLocalStorageLayout()` applies the chain on the first operation of
`LocalStorageProjectRepository`.
