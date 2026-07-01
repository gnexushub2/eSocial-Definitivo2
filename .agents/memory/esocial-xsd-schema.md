---
name: eSocial S-2500/S-2501 schema v_S_01_03_00
description: Key structural differences vs. the older schema version, for evtProcTrab (S-2500) and evtContProc (S-2501). Consult before editing artifacts/api-server/src/lib/esocial-xml.ts.
---

The official XSDs for v_S_01_03_00 (evtProcTrab.xsd, evtContProc.xsd, tipos.xsd) were extracted from a user-provided ZIP and used as source of truth. Key renames/restructuring vs. the old generator:

## S-2500 (evtProcTrab)
- `ideProcesso` → `infoProcesso`; `nrProc` → `nrProcTrab`; `obs` → `obsProcTrab`.
- New required-conditional block `dadosCompl/infoProcJud` (dtSent, ufVara, codMunic, idVara) — required only when `origem` is 1 (reclamatória) or 3 (CCP/extrajudicial/NINTER).
- `dadosProcTrab` → `ideTrab`; top-level `infoVinc` → `infoContr`.
- `reconhVinculo` renamed **and semantically reversed** to `indContr`: old `reconhVinculo=S` (court recognized a NEW bond, not in eSocial) maps to `indContr=N`; old `=N` maps to `indContr=S`.
- `reintegrado`→`indReint`, `reconhCateg`→`indCateg`, `reconhNatAtiv`→`indNatAtiv`, `reconhMtvDeslig`→`indMotDeslig`.
- `tpContr=6` at the `infoContr` level means TSVE (trabalhador sem vínculo de emprego) — must emit `infoCompl/infoTerm` instead of `infoCompl/infoVinc` for that case.
- For `tpContr != 6`, `infoCompl/infoVinc` requires `tpRegTrab` (1=CLT/2=Estatutário/3=especial) and `tpRegPrev` (1=RGPS/2=RPPS/3=próprio) plus `dtAdm`; `infoDeslig` (dtDeslig+mtvDeslig) nested inside when there's a termination.
- `infoCons` → `ideEstab/infoVlr` (compIni/compFim were iniProc/fimProc; repercProc/indReperc was repercussao; indenSD/indenAbono were indIndenSD/indIndenAbono).
- FGTS and CP calculation bases (previously separate `infoBCFGTS`/`infoCPCalc` blocks) now merge into a single `idePeriodo` list per `perRef`, each containing `baseCalculo` (vrBcCpMensal/vrBcCp13) and `infoFGTS` (vrBcFGTSProcTrab/Sefip/DecAnt).

## S-2501 (evtContProc)
- Root element renamed `evtCP` → `evtContProc`; namespace path is `.../evt/evtContProc/v_S_01_03_00`.
- `ideProcesso` → `ideProc`, with `nrProcTrab` (was `nrProc`) and `perApurPgto` (was `dtPgto`), scoped as a mensal AAAA-MM.
- The old element tree (`infoCPTrab`, `infoCPSeg`, `infoPgto/infoIR`, etc.) does **not** exist in the new schema. It's replaced by `ideTrab/calcTrib/infoCRContrib`, which is **attribute-based**, not element-based:
  ```xml
  <calcTrib perRef="AAAA-MM" vrBcCpMensal="X" vrBcCp13="Y">
    <infoCRContrib tpCR="codigoReceita" vrCR="valor"/>
  </calcTrib>
  ```
- IRRF (`infoCRIRRF`) in the new schema is a deeply nested structure (dedDepen, penAlim, infoRRA, etc.) that was NOT reimplemented — current generator only handles the CP/`infoCRContrib` path. This is a known scope gap if the user later asks for IR support in S-2501.

**Why this matters:** the generator previously targeted an older/incorrect schema version; several element names, and even the semantics of one flag (`reconhVinculo`/`indContr`), were inverted. Any further eSocial XML changes should re-check the actual XSD rather than assume field-name parity with the old generator.
