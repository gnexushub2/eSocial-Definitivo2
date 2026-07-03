---
name: eSocial client form → transmission data flow
description: The client questionnaire (Formulario.tsx) collects per-competência tax/FGTS bases that must be explicitly mapped into NovaTransmissao's escrituração fields — they are not automatic.
---

`processFormsTable.competenciaValores` (JSON, keyed by `AAAA-MM`) is filled by clients in
`Formulario.tsx` Etapa 5, but nothing subscribes to it automatically. `NovaTransmissao.tsx`
only pre-fills the top-level `d25`/`d25o1` scalar fields (nrProc, cpfTrab, datas, etc.) from
`selectedForm` — it does NOT read `competenciaValores` for the S-2500 `bcBases` table.

**Why:** Without an explicit parse step, accountants had to manually retype every competência
that clients already filled in, or (worse) submit escriturações with empty/zero bases — the
eSocial XML would still generate but with no `idePeriodo` data, silently producing invalid
submissions.

**How to apply:** When adding new client-collected per-period fields (e.g. Etapa 4.6's FGTS
13º columns), always add a corresponding mapping step in `NovaTransmissao.tsx`'s
`selectedForm` pre-fill effect (see `parseCompetenciaValoresToBcBases`) — do not assume DB
storage implies the data reaches the XML generator. Same caution applies to `buildVirtualEmployee`
in `transmissions.ts`, which also does not read `competenciaValores`.
