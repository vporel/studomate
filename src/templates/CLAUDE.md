# Project templates

Templates are pre-configured projects offered when creating a new project (variables, HMI pages,
widgets). Each one lives in `xxx.template.ts` and is registered in `index.ts`.

Templates do not go through the migration pipeline. When `PROJECT_SCHEMA_VERSION` is bumped, check
that the data produced by each `createXxxProject()` function conforms to the new schema, update it
if needed, and test creating a project from each template.
