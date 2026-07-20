---
name: api-client-react type rebuild chain
description: Steps required when adding a new field that must flow from DB schema through to the esocial frontend TypeScript types.
---

## Rule
Adding a field to the DB schema / OpenAPI spec requires rebuilding two packages before the esocial frontend sees the updated TypeScript types.

## Chain (in order)
1. `lib/db/src/schema/<table>.ts` — add the Drizzle column.
2. Run the DB migration (`executeSql` or `drizzle-kit push`).
3. `lib/api-spec/openapi.yaml` — add the field to both the response schema (e.g. `ProcessForm`) and the input schema (e.g. `ProcessFormInput`).
4. `lib/api-client-react/src/generated/api.schemas.ts` — add the field to the matching TypeScript interfaces (hand-edit since there is no codegen script).
5. `npx tsc --project lib/db/tsconfig.json` — rebuild DB declarations (dist/).
6. `npx tsc --project lib/api-client-react/tsconfig.json` — rebuild api-client-react declarations (dist/).
7. Now `artifacts/esocial` and `artifacts/api-server` TypeScript checks pass.

**Why:** The esocial tsconfig references `lib/api-client-react` via `composite` project reference — it reads from `dist/*.d.ts`, not `src/`. Without rebuilding the dist, `tsc --noEmit` on esocial will error even if src was updated.

**How to apply:** Whenever a new column/field is added to any table that is exposed through the API (i.e. has a matching OpenAPI schema), follow all 7 steps above.
