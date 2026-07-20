import type { Employee, Transmission } from "@workspace/db";

// ─── S-2500 input ──────────────────────────────────────────────────────────
export interface S2500BcFgts {
  perRef: string;
  vrBcFGTS: number;           // alias → vrBcFGTSProcTrab
  vrBcFGTSProcTrab?: number;  // base FGTS ainda não declarada
  vrBcFGTSSEFIP?: number;     // base declarada apenas em SEFIP (→ vrBcFGTSSefip)
  vrBcFGTSeSocial?: number;   // base declarada no eSocial e não recolhida (→ vrBcFGTSDecAnt)
}
export interface S2500BcCp {
  perRef: string;
  vrBcCP: number;             // alias → vrBcCpMensal
  vrBcCpMensal?: number;
  vrBcCp13?: number;          // 13º salário CP base
}

export interface S2500Competencia {
  perRef: string;
  vrBcFGTS: number;
  vrBcCP: number;
  aposentadoriaEspecial?: boolean;
}

export interface S2500Data {
  // ── infoProcesso ──────────────────────────────────────────────────────────
  nrProc?: string;            // nrProcTrab
  origem?: string;            // "1"-"7" direct code OR legacy text
  origemCode?: string;        // explicit direct code (alias)
  obsProc?: string;           // obsProcTrab

  // Dados do processo judicial (infoProcJud) — obrigatório para origem 1 ou 3
  dtSent?: string;            // data da sentença (YYYY-MM-DD)
  ufVara?: string;            // UF da vara (2 chars)
  codMunic?: string;          // código município IBGE (7 digits)
  idVara?: string;            // identificação/número da vara

  // ── ideTrab ───────────────────────────────────────────────────────────────
  cpfTrab?: string;
  nmTrab?: string;
  dtNascto?: string;
  nis?: string;               // PIS/NIS (não usado no new schema mas mantido)

  // ── infoContr ─────────────────────────────────────────────────────────────
  tpContr?: string;           // tipo vínculo/contrato (1-9 no novo schema)
  indContr?: string;          // "S" contrato existe no RET / "N" novo
  // Derivado de reconhecimentoVinculo: S→indContr=N ; N→indContr=S
  reconhecimentoVinculo?: string;   // legado
  dtAdmOrig?: string;         // data admissão original (opcional)
  indReint?: string;          // "S"/"N" — era reintegrado
  reintegrado?: string;       // legado → indReint
  indCateg?: string;          // "S"/"N" — era reconhCateg
  reconhCateg?: string;       // legado → indCateg
  indNatAtiv?: string;        // "S"/"N" — era reconhNatAtiv
  reconhNatAtiv?: string;     // legado → indNatAtiv
  indMotDeslig?: string;      // "S"/"N" — era reconhMtvDeslig
  reconhMtvDeslig?: string;   // legado → indMotDeslig
  matricula?: string;
  codCateg?: string;          // código categoria (ex: "101")

  // ── infoCompl/infoVinc (para tpContr != 6) ───────────────────────────────
  tpRegTrab?: string;         // 1=CLT, 2=Estatutário, 3=Legislação especial
  tpRegPrev?: string;         // 1=RGPS, 2=RPPS, 3=Regime Próprio
  dtAdm?: string;             // data de admissão (legado: dtAdmOrig)
  dtDeslig?: string;
  mtvDeslig?: string;
  indAvPrev?: string;         // removido do novo schema neste nível

  // ── ideEstab/infoVlr (era infoCons) ───────────────────────────────────────
  iniProc?: string;           // → compIni (AAAA-MM)
  fimProc?: string;           // → compFim (AAAA-MM)
  repercussao?: string;       // → indReperc (1-5)
  indIndenSD?: string;        // "S" → <indenSD>S</indenSD>
  indIndenAbono?: string;     // "S" → <indenAbono>S</indenAbono>

  // Bases de cálculo por período (novo: idePeriodo unificado)
  infoBCFGTS?: S2500BcFgts[];
  infoCPCalc?: S2500BcCp[];
  infoBCFGTSDec?: S2500BcFgts[];
  infoCPCalcDec?: S2500BcCp[];
  infoAgNocivo?: { grauExposicao: string };

  // Legado: tabela unificada
  competencias?: S2500Competencia[];

  // ── Controle de emissão ───────────────────────────────────────────────────
  indRetif?: string;
  nrRec?: string;
  tpAmb?: string;
  procEmi?: string;           // "1"=app empregador "2"=app gov (default "1")
  verProc?: string;           // versão do processo (default "1.0")
  tpInscEmpregador?: string;  // "1"=CNPJ "2"=CPF — usado em ideEmpregador/ideEstab/ideTransmissor
}

// ─── S-2501 input ──────────────────────────────────────────────────────────
export interface S2501CpMensal {
  perRef: string;
  brBasCP:  number;
  vrBcCP?:  number;
  vlrCPSeg: number;
  vrCPSeg?: number;
  vlrCPEmp: number;
  vrCPEmp?: number;
  vlrCPSat: number;
  vrCPSat?: number;
}

export interface S2501TribRow {
  perRef: string;
  vrBcCP: string;
  vrBcCPDec?: string;
  codReceita: string;
  valor: string;
}

export interface S2501Data {
  cpfTrab?: string;
  nmTrab?: string;
  nrProc?: string;
  obsProc?: string;
  dtPgto?: string;
  tpIR?: string;
  baseIR?: number;
  impDevido?: number;
  cpMensal?: S2501CpMensal[];
  infoCPMensal?: S2501CpMensal[];
  infoCPDec?: S2501CpMensal[];
  tributacoes?: S2501TribRow[];
  temFGTS?: boolean;
  dtArqBase?: string;
  percFGTS?: string;
  vrBcFGTS?: number;
  vrFGTS?: number;
  indRetif?: string;
  nrRec?: string;
  procEmi?: string;           // "1"=app empregador "2"=app gov (default "1")
  verProc?: string;           // versão do processo (default "1.0")
  tpInscEmpregador?: string;  // "1"=CNPJ "2"=CPF (default "1")
}

// ─── helpers ───────────────────────────────────────────────────────────────
function cleanCpf(cpf: string): string  { return cpf.replace(/\D/g, ""); }
function cleanCnpj(cnpj: string): string { return cnpj.replace(/\D/g, ""); }

function toIsoDate(date: string): string {
  if (!date) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(date)) {
    const [d, m, y] = date.split("/");
    return `${y}-${m}-${d}`;
  }
  return date;
}

function toMonthRef(date: string): string {
  if (!date) return "";
  if (/^\d{4}-\d{2}$/.test(date)) return date;
  if (/^\d{2}\/\d{4}$/.test(date)) {
    const [m, y] = date.split("/");
    return `${y}-${m}`;
  }
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(date)) {
    const [, m, y] = date.split("/");
    return `${y}-${m}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date.slice(0, 7);
  return date;
}

function parseBr(s: string): number {
  const str = String(s ?? "0").trim();
  if (!str) return 0;
  if (str.includes(",")) {
    return parseFloat(str.replace(/\./g, "").replace(",", ".")) || 0;
  }
  return parseFloat(str) || 0;
}

function competenciaToPerRef(comp: string): string {
  if (/^\d{2}\/\d{4}$/.test(comp)) {
    const [m, y] = comp.split("/");
    return `${y}-${m}`;
  }
  return comp;
}

function fmtVal(n: number): string { return n.toFixed(2); }

function origemCode(origem: string | undefined): string {
  if (!origem) return "1";
  if (/^[1-7]$/.test(origem)) return origem;
  if (origem.includes("CCP") || origem.includes("NINTER") || origem.includes("Extrajudicial")) return "3";
  if (origem.includes("TAC")) return "4";
  if (origem.includes("PERT")) return "2";
  if (origem.includes("rescis") || origem.includes("Rescis")) return "5";
  return "1";
}

function mtvDesligCode(motivo: string | undefined): string {
  if (!motivo) return "99";
  if (/^\d{2}$/.test(motivo)) return motivo;
  const map: Record<string, string> = {
    "Sem justa causa": "02", "Pedido de demissão": "11",
    "Rescisão indireta": "08", "Término contrato": "05",
    "Justa causa": "07", "Acordo": "34", "Outros": "99",
  };
  return map[motivo] ?? "99";
}

function tpIRCode(tipo: string | undefined): string {
  if (!tipo) return "1";
  if (/^[1-4]$/.test(tipo)) return tipo;
  const map: Record<string, string> = {
    "RRA": "1", "Competência": "2", "Exclusiva": "3", "Isenta": "4",
  };
  return map[tipo] ?? "1";
}

// Resolves indContr from multiple possible field sources
function resolveIndContr(s2500: S2500Data | undefined): string {
  // Direct new field takes priority
  if (s2500?.indContr === "S" || s2500?.indContr === "N") return s2500.indContr;
  // Derive from legado reconhecimentoVinculo (semantics reversed):
  //   reconhVinculo=S → court recognized NEW employment (not in eSocial) → indContr=N
  //   reconhVinculo=N → employment already registered in eSocial → indContr=S
  const rv = s2500?.reconhecimentoVinculo;
  if (rv === "S") return "N";
  if (rv === "N") return "S";
  return "N";
}

function resolveSimNao(direct: string | undefined, legado: string | undefined): string {
  if (direct === "S" || direct === "N") return direct;
  if (legado === "S") return "S";
  return "N";
}

// ─── S-2500 — evtProcTrab (v_S_01_03_00) ───────────────────────────────────
export function generateS2500Xml(
  transmission: Transmission,
  employees: Employee[],
  s2500?: S2500Data,
): string {
  const cnpj      = cleanCnpj(transmission.cnpjEmpregador);
  const tpAmb     = (s2500?.tpAmb ?? transmission.ambiente) === "producao" ? "1" : "2";
  const indRetif  = (s2500?.indRetif === "Retificação" || s2500?.indRetif === "2") ? "2" : "1";
  const nrRec     = s2500?.nrRec ?? "";
  const procEmi   = s2500?.procEmi ?? "1";
  const verProc   = s2500?.verProc ?? "1.0";
  const tpInscEmp = s2500?.tpInscEmpregador ?? "1";
  const nrProcTrab = s2500?.nrProc ?? "";
  const origem     = origemCode(s2500?.origemCode ?? s2500?.origem);
  const origNum    = parseInt(origem, 10);

  // ── Bases de cálculo: merge FGTS + CP por período ──────────────────────────
  const bcFGTSRows: S2500BcFgts[] = s2500?.infoBCFGTS?.length
    ? s2500.infoBCFGTS
    : (s2500?.competencias ?? []).map(c => ({ perRef: c.perRef, vrBcFGTS: c.vrBcFGTS }));

  const bcCPRows: S2500BcCp[] = s2500?.infoCPCalc?.length
    ? s2500.infoCPCalc
    : (s2500?.competencias ?? []).map(c => ({ perRef: c.perRef, vrBcCP: c.vrBcCP }));

  const bcCPDecRows: S2500BcCp[] = s2500?.infoCPCalcDec ?? [];

  const allPeriods = new Set<string>();
  for (const r of bcFGTSRows) allPeriods.add(competenciaToPerRef(r.perRef));
  for (const r of bcCPRows)   allPeriods.add(competenciaToPerRef(r.perRef));
  for (const r of bcCPDecRows) allPeriods.add(competenciaToPerRef(r.perRef));
  const sortedPeriods = [...allPeriods].sort();

  const grau = s2500?.infoAgNocivo?.grauExposicao?.trim();
  const hasGrau = grau !== undefined && ["1","2","3"].includes(grau);

  const workerList = employees.length > 0 ? employees : [null];

  const eventosXml = workerList.map((emp, idx) => {
    const nrEvt = `EVT${String(idx + 1).padStart(4, "0")}`;

    const cpfTrab  = s2500?.cpfTrab  ? cleanCpf(s2500.cpfTrab)  : (emp ? cleanCpf(emp.cpf) : "");
    const nmTrab   = s2500?.nmTrab   ?? (emp?.nome ?? "");
    const dtNascto = toIsoDate(s2500?.dtNascto ?? "");
    const dtAdm    = toIsoDate(s2500?.dtAdm ?? s2500?.dtAdmOrig ?? (emp?.dataAdmissao ?? ""));
    const dtDeslig = toIsoDate(s2500?.dtDeslig ?? (emp?.dataDesligamento ?? ""));
    const mtvDeslig = mtvDesligCode(s2500?.mtvDeslig ?? (emp?.motivoDesligamento ?? undefined));
    const tpContr  = s2500?.tpContr ?? "1";
    const isTSVE   = tpContr === "6";
    const matricula = s2500?.matricula ?? (emp?.matricula ?? "");
    const indContr  = resolveIndContr(s2500);
    const indReint  = resolveSimNao(s2500?.indReint, s2500?.reintegrado);
    const indCateg  = resolveSimNao(s2500?.indCateg, s2500?.reconhCateg);
    const indNatAtiv = resolveSimNao(s2500?.indNatAtiv, s2500?.reconhNatAtiv);
    const indMotDeslig = resolveSimNao(s2500?.indMotDeslig, s2500?.reconhMtvDeslig);
    const tpRegTrab = s2500?.tpRegTrab ?? "1";
    const tpRegPrev = s2500?.tpRegPrev ?? "1";
    const compIni   = s2500?.iniProc ?? "";
    const compFim   = s2500?.fimProc ?? "";
    const indReperc = s2500?.repercussao ?? "9";
    const obsProcTrab = s2500?.obsProc ?? "";
    const codCateg  = s2500?.codCateg ?? "";
    const dtSent    = toIsoDate(s2500?.dtSent ?? "");
    const ufVara    = s2500?.ufVara ?? "";
    const codMunic  = s2500?.codMunic ?? "";
    const idVara    = s2500?.idVara ?? "";

    const retifXml = indRetif === "2" && nrRec
      ? `\n            <nrRec>${nrRec}</nrRec>` : "";

    // infoProcJud — obrigatório quando origem = 1 (judicial) ou 3 (CCP/extrajudicial)
    const hasJudicial = (origNum === 1 || origNum === 3) && dtSent && ufVara && codMunic && idVara;
    const dadosComplXml = hasJudicial
      ? `
          <dadosCompl>
            <infoProcJud>
              <dtSent>${dtSent}</dtSent>
              <ufVara>${ufVara}</ufVara>
              <codMunic>${codMunic}</codMunic>
              <idVara>${idVara}</idVara>
            </infoProcJud>
          </dadosCompl>`
      : "";

    // infoCompl/infoVinc — obrigatório para tpContr != 6 (emprego formal)
    let infoComplXml = "";
    if (!isTSVE) {
      const infoDesligXml = dtDeslig
        ? `
                <infoDeslig>
                  <dtDeslig>${dtDeslig}</dtDeslig>
                  <mtvDeslig>${mtvDeslig}</mtvDeslig>
                </infoDeslig>`
        : "";
      infoComplXml = `
              <infoCompl>
                <infoVinc>
                  <tpRegTrab>${tpRegTrab}</tpRegTrab>
                  <tpRegPrev>${tpRegPrev}</tpRegPrev>
                  <dtAdm>${dtAdm || "2000-01-01"}</dtAdm>${infoDesligXml}
                </infoVinc>
              </infoCompl>`;
    } else if (dtDeslig) {
      // TSVE — infoTerm no lugar de infoVinc
      infoComplXml = `
              <infoCompl>
                <infoTerm>
                  <dtTerm>${dtDeslig}</dtTerm>
                </infoTerm>
              </infoCompl>`;
    }

    // ideEstab/infoVlr com idePeriodo unificado
    const indReperc5 = parseInt(indReperc, 10);
    const needsPeriodo = (indReperc5 === 1 || indReperc5 === 5) && sortedPeriods.length > 0;

    const idePeriodosXml = needsPeriodo
      ? sortedPeriods.map(perRef => {
          const fgts = bcFGTSRows.find(r => competenciaToPerRef(r.perRef) === perRef);
          const cp   = bcCPRows.find(r => competenciaToPerRef(r.perRef) === perRef);
          const cpd  = bcCPDecRows.find(r => competenciaToPerRef(r.perRef) === perRef);

          const vrBcCpMensal = fmtVal(cp?.vrBcCpMensal ?? cp?.vrBcCP ?? 0);
          const vrBcCp13Val  = cpd ? fmtVal(cpd.vrBcCp13 ?? cpd.vrBcCpMensal ?? cpd.vrBcCP ?? 0) : "";
          const vrBcFGTS     = fmtVal(fgts?.vrBcFGTSProcTrab ?? fgts?.vrBcFGTS ?? 0);
          const vrBcFGTSSef  = fgts?.vrBcFGTSSEFIP ? fmtVal(fgts.vrBcFGTSSEFIP) : "";
          const vrBcFGTSDec  = fgts?.vrBcFGTSeSocial ? fmtVal(fgts.vrBcFGTSeSocial) : "";

          const hasBC   = cp !== undefined || cpd !== undefined;
          const hasFGTS = fgts !== undefined && parseFloat(vrBcFGTS) >= 0;

          return `                <idePeriodo>
                  <perRef>${perRef}</perRef>${hasBC ? `
                  <baseCalculo>
                    <vrBcCpMensal>${vrBcCpMensal}</vrBcCpMensal>${vrBcCp13Val ? `
                    <vrBcCp13>${vrBcCp13Val}</vrBcCp13>` : ""}${hasGrau ? `
                    <infoAgNocivo>
                      <grauExp>${grau}</grauExp>
                    </infoAgNocivo>` : ""}
                  </baseCalculo>` : ""}${hasFGTS ? `
                  <infoFGTS>
                    <vrBcFGTSProcTrab>${vrBcFGTS}</vrBcFGTSProcTrab>${vrBcFGTSSef ? `
                    <vrBcFGTSSefip>${vrBcFGTSSef}</vrBcFGTSSefip>` : ""}${vrBcFGTSDec ? `
                    <vrBcFGTSDecAnt>${vrBcFGTSDec}</vrBcFGTSDecAnt>` : ""}
                  </infoFGTS>` : ""}
                </idePeriodo>`;
        }).join("\n")
      : "";

    const infoVlrXml = compIni && compFim
      ? `
              <infoVlr>
                <compIni>${compIni}</compIni>
                <compFim>${compFim}</compFim>
                <indReperc>${indReperc}</indReperc>${s2500?.indIndenSD === "S" ? `
                <indenSD>S</indenSD>` : ""}${s2500?.indIndenAbono === "S" ? `
                <indenAbono>S</indenAbono>` : ""}${idePeriodosXml ? `
${idePeriodosXml}` : ""}
              </infoVlr>`
      : "";

    return `    <evento Id="${nrEvt}">
      <eSocial xmlns="http://www.esocial.gov.br/schema/evt/evtProcTrab/v_S_01_03_00">
        <evtProcTrab Id="${nrEvt}">
          <ideEvento>
            <indRetif>${indRetif}</indRetif>${retifXml}
            <tpAmb>${tpAmb}</tpAmb>
            <procEmi>${procEmi}</procEmi>
            <verProc>${verProc}</verProc>
          </ideEvento>
          <ideEmpregador>
            <tpInsc>${tpInscEmp}</tpInsc>
            <nrInsc>${cnpj}</nrInsc>
          </ideEmpregador>
          <infoProcesso>
            <origem>${origem}</origem>
            <nrProcTrab>${nrProcTrab}</nrProcTrab>${obsProcTrab ? `
            <obsProcTrab>${obsProcTrab}</obsProcTrab>` : ""}${dadosComplXml}
          </infoProcesso>
          <ideTrab>
            <cpfTrab>${cpfTrab}</cpfTrab>${nmTrab ? `
            <nmTrab>${nmTrab}</nmTrab>` : ""}${dtNascto ? `
            <dtNascto>${dtNascto}</dtNascto>` : ""}
            <infoContr>
              <tpContr>${tpContr}</tpContr>
              <indContr>${indContr}</indContr>${s2500?.dtAdmOrig ? `
              <dtAdmOrig>${toIsoDate(s2500.dtAdmOrig)}</dtAdmOrig>` : ""}${indReint === "S" ? `
              <indReint>S</indReint>` : ""}
              <indCateg>${indCateg}</indCateg>
              <indNatAtiv>${indNatAtiv}</indNatAtiv>
              <indMotDeslig>${indMotDeslig}</indMotDeslig>${matricula ? `
              <matricula>${matricula}</matricula>` : ""}${codCateg ? `
              <codCateg>${codCateg}</codCateg>` : ""}${infoComplXml}
              <ideEstab>
                <tpInsc>${tpInscEmp}</tpInsc>
                <nrInsc>${cnpj}</nrInsc>${infoVlrXml}
              </ideEstab>
            </infoContr>
          </ideTrab>
        </evtProcTrab>
      </eSocial>
    </evento>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<eSocial xmlns="http://www.esocial.gov.br/schema/lote/eventos/envio/v01_01_00">
  <envioLoteEventos grupo="1">
    <ideEmpregador>
      <tpInsc>${tpInscEmp}</tpInsc>
      <nrInsc>${cnpj}</nrInsc>
    </ideEmpregador>
    <ideTransmissor>
      <tpInsc>${tpInscEmp}</tpInsc>
      <nrInsc>${cnpj}</nrInsc>
    </ideTransmissor>
    <eventos>
${eventosXml}
    </eventos>
  </envioLoteEventos>
</eSocial>`;
}

// ─── S-2501 — evtContProc (v_S_01_03_00) ──────────────────────────────────
export function generateS2501Xml(
  transmission: Transmission,
  employees: Employee[],
  s2501?: S2501Data,
): string {
  const cnpj       = cleanCnpj(transmission.cnpjEmpregador);
  const tpAmb      = transmission.ambiente === "producao" ? "1" : "2";
  const indRetif   = (s2501?.indRetif === "Retificação" || s2501?.indRetif === "2") ? "2" : "1";
  const nrRec      = s2501?.nrRec ?? "";
  const nrProcTrab = s2501?.nrProc ?? "";
  const perApurPgto = toMonthRef(s2501?.dtPgto ?? new Date().toISOString().slice(0, 7));
  const procEmi    = s2501?.procEmi ?? "1";
  const verProc    = s2501?.verProc ?? "1.0";
  const tpInscEmp  = s2501?.tpInscEmpregador ?? "1";

  const tributacoes: S2501TribRow[] = s2501?.tributacoes ?? [];

  // Group tributacoes by perRef
  const tribByPerRef = new Map<string, S2501TribRow[]>();
  for (const t of tributacoes) {
    const k = competenciaToPerRef(t.perRef);
    if (!tribByPerRef.has(k)) tribByPerRef.set(k, []);
    tribByPerRef.get(k)!.push(t);
  }
  const sortedPeriods = [...tribByPerRef.keys()].sort();

  const retifXml = indRetif === "2" && nrRec
    ? `\n            <nrRec>${nrRec}</nrRec>` : "";

  // ── infoIR — quando há incidência de IRRF ───────────────────────────────
  const buildInfoIRXml = (): string => {
    if (!s2501?.tpIR) return "";
    const tpIR = tpIRCode(s2501.tpIR);
    const vrRendTrib = fmtVal(s2501.baseIR ?? 0);
    const vrIR = fmtVal(s2501.impDevido ?? 0);
    return `
            <infoIR>
              <tpIR>${tpIR}</tpIR>
              <vrRendTrib>${vrRendTrib}</vrRendTrib>
              <vrIR>${vrIR}</vrIR>
            </infoIR>`;
  };

  // ── infoCPSeg — CP mensal e 13º do segurado ─────────────────────────────
  const buildInfoCPSegXml = (): string => {
    const mensalRows: S2501CpMensal[] = s2501?.infoCPMensal ?? s2501?.cpMensal ?? [];
    const decRows:    S2501CpMensal[] = s2501?.infoCPDec ?? [];
    if (mensalRows.length === 0 && decRows.length === 0) return "";

    const mapRow = (tag: string, r: S2501CpMensal) =>
      `\n              <${tag}>
                <perRef>${r.perRef}</perRef>
                <vrBcCP>${fmtVal(r.vrBcCP ?? r.brBasCP ?? 0)}</vrBcCP>
                <vrCPSeg>${fmtVal(r.vrCPSeg ?? r.vlrCPSeg ?? 0)}</vrCPSeg>
                <vrCPEmp>${fmtVal(r.vrCPEmp ?? r.vlrCPEmp ?? 0)}</vrCPEmp>
                <vrCPSat>${fmtVal(r.vrCPSat ?? r.vlrCPSat ?? 0)}</vrCPSat>
              </${tag}>`;

    const mensalXml = mensalRows.map(r => mapRow("infoCPMensal", r)).join("");
    const decXml    = decRows.map(r => mapRow("infoCPDec", r)).join("");
    return `
            <infoCPSeg>${mensalXml}${decXml}
            </infoCPSeg>`;
  };

  // ── infoFGTS ─────────────────────────────────────────────────────────────
  const buildInfoFGTSXml = (): string => {
    if (!s2501?.temFGTS || !s2501.dtArqBase) return "";
    return `
            <infoFGTS>
              <dtArqBase>${toMonthRef(s2501.dtArqBase)}</dtArqBase>
              <percFGTS>${s2501.percFGTS ?? "8"}</percFGTS>
              <vrBcFGTS>${fmtVal(s2501.vrBcFGTS ?? 0)}</vrBcFGTS>
              <vrFGTS>${fmtVal(s2501.vrFGTS ?? 0)}</vrFGTS>
            </infoFGTS>`;
  };

  const workerList = employees.length > 0 ? employees : [null];

  const eventosXml = workerList.map((emp, idx) => {
    const nrEvt   = `EVT${String(idx + 1).padStart(4, "0")}`;
    const cpfTrab = s2501?.cpfTrab ? cleanCpf(s2501.cpfTrab) : (emp ? cleanCpf(emp.cpf) : "");
    const nmTrab  = s2501?.nmTrab ?? emp?.nome ?? "";

    // Build calcTrib entries (one per perRef)
    const calcTribXml = sortedPeriods.map(perRef => {
      const rows = tribByPerRef.get(perRef)!;
      const vrBcCpMensal = fmtVal(parseBr(rows[0].vrBcCP));
      const vrBcCp13     = fmtVal(parseBr(rows[0].vrBcCPDec ?? "0"));

      const crContribXml = rows
        .filter(r => r.codReceita && parseBr(r.valor) > 0)
        .map(r => `              <infoCRContrib tpCR="${r.codReceita}" vrCR="${fmtVal(parseBr(r.valor))}"/>`)
        .join("\n");

      return `            <calcTrib perRef="${perRef}" vrBcCpMensal="${vrBcCpMensal}" vrBcCp13="${vrBcCp13}">
${crContribXml}
            </calcTrib>`;
    }).join("\n");

    const infoIRXml    = buildInfoIRXml();
    const infoCPSegXml = buildInfoCPSegXml();
    const infoFGTSXml  = buildInfoFGTSXml();

    return `    <evento Id="${nrEvt}">
      <eSocial xmlns="http://www.esocial.gov.br/schema/evt/evtContProc/v_S_01_03_00">
        <evtContProc Id="${nrEvt}">
          <ideEvento>
            <indRetif>${indRetif}</indRetif>${retifXml}
            <tpAmb>${tpAmb}</tpAmb>
            <procEmi>${procEmi}</procEmi>
            <verProc>${verProc}</verProc>
          </ideEvento>
          <ideEmpregador>
            <tpInsc>${tpInscEmp}</tpInsc>
            <nrInsc>${cnpj}</nrInsc>
          </ideEmpregador>
          <ideProc>
            <nrProcTrab>${nrProcTrab || nrEvt}</nrProcTrab>
            <perApurPgto>${perApurPgto}</perApurPgto>${s2501?.obsProc ? `
            <obs>${s2501.obsProc}</obs>` : ""}
          </ideProc>
          <ideTrab>
            <cpfTrab>${cpfTrab}</cpfTrab>${nmTrab ? `
            <nmTrab>${nmTrab}</nmTrab>` : ""}${infoIRXml}${infoCPSegXml}${infoFGTSXml}${calcTribXml ? `
${calcTribXml}` : ""}
          </ideTrab>
        </evtContProc>
      </eSocial>
    </evento>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<eSocial xmlns="http://www.esocial.gov.br/schema/lote/eventos/envio/v01_01_00">
  <envioLoteEventos grupo="2">
    <ideEmpregador>
      <tpInsc>${tpInscEmp}</tpInsc>
      <nrInsc>${cnpj}</nrInsc>
    </ideEmpregador>
    <ideTransmissor>
      <tpInsc>${tpInscEmp}</tpInsc>
      <nrInsc>${cnpj}</nrInsc>
    </ideTransmissor>
    <eventos>
${eventosXml}
    </eventos>
  </envioLoteEventos>
</eSocial>`;
}
