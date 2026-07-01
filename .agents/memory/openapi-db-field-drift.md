---
name: OpenAPI vs DB schema field drift
description: The DB schema (Drizzle) can define columns that were never exposed through openapi.yaml, so frontend code using generated types will not see them.
---

`lib/db/src/schema/process-forms.ts` has more columns than are exposed in `lib/api-spec/openapi.yaml`'s `ProcessForm` schema. Example: `dataDecisao` and `categoriaEmpregado` exist in the DB table but were never added to the OpenAPI spec, so the generated Zod/TS types (`ProcessForm`) don't include them — frontend code referencing them fails typecheck with "Property does not exist on type 'ProcessForm'".

The correct corresponding OpenAPI fields for judicial/regime data turned out to be: `dataSentencaHomologacao`, `regimeTrabalhista`, `regimePrevidenciario`, `uf`, `vara` (all present in the spec).

**Why this matters:** grepping the DB schema file alone is not sufficient to know what a frontend can actually read — always cross-check `lib/api-spec/openapi.yaml`'s schema block (source of truth for generated client types) before wiring up new frontend fields to "existing" data.

**How to apply:** when auto-filling a form from an API-fetched object, verify field names against the openapi.yaml schema (or the generated `lib/api-zod/src/generated/api.ts`), not just the raw DB table definition.
