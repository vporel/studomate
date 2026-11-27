# Application version and "what's new" (`APP_VERSION`, `WHATS_NEW_VERSION`)

Two versions, format `vX.Y.Z`:

- `APP_VERSION` (`src/app-info.ts`): the release, shown in the startup footer. Bumped by every
  release, including those with no news to announce.
- `WHATS_NEW_VERSION` (`whats-new-slides.ts`): the last release that came with news, the one the
  carousel's slides belong to. It never exceeds `APP_VERSION` (a test checks it).

Both are recorded in `localStorage`: `studomate_whats_new_version`
(`src/persistence/whats-new-version.storage.ts`) holds the last `WHATS_NEW_VERSION` seen, and
`studomate_app_version` (`src/persistence/app-version.storage.ts`) the last `APP_VERSION` opened.
On any route (`/app` and the public pages), `WhatsNew` (`src/ui/components/whats-new/`) first
brings the `localStorage` layout up to date (`hasProjects()` does not migrate), records
`APP_VERSION`, then compares `WHATS_NEW_VERSION` with the stored one: no stored version, it is
written silently, unless local projects already exist
(`LocalStorageProjectRepository.hasProjects()`), in which case the carousel is shown; same version,
nothing happens; different version, it is updated and the `WhatsNewModal` carousel is shown. A
downgrade is not handled specially. A fresh browser (no version key, no project) is detected
**before** the layout migration and only gets both versions written silently: the `v1-to-v2`
layout migration stamps frozen older versions, which would otherwise pass for news on the very
first visit.

The modal's visibility lives in `whatsNewStore` (`src/ui/stores/whats-new/`): the version shown in
the startup footer and the Help menu's "Nouveautés" entry reopen it at any time.

The carousel presents **the current version's news only** (no cumulative history). Its slides are
declared by id in `whats-new-slides.ts`, with a `title` and a `body` under `whatsNew.slides.<id>`
in every locale (`whatsNew.json`).

Any **notable new feature** (not a minor bug fix or a small interface tweak) comes with a slide.
Ask whether the current `WHATS_NEW_VERSION` is deployed (root `CLAUDE.md`, "Versioned artifacts"):

- if not, stay on the current version and add the slide(s) to it;
- if so, the developer chooses the new number: **never guess or increment it yourself**. Then
  replace the slides with those of the new version and set `WHATS_NEW_VERSION` and `APP_VERSION`
  to it.

A release with no notable feature only changes `APP_VERSION`: the slides and `WHATS_NEW_VERSION`
stay, and browsers that already saw the carousel are not shown it again.
