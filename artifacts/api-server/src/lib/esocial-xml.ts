import type { Employee, Transmission } from "@workspace/db";

// ─── S-2500 input ──────────────────────────────────────────────────────────
export interface S2500BcFgts {
  perRef: string;
  vrBcFGTS: number;
  vrBcFGTSSEFIP?: number;   // base declarada apenas em SEFIP
  vrBcFGTSeSocial?: number; // base declarada anteriormente no eSocial e ainda não recolhida
}
export interface S2500BcCp   { perRef: string; vrBcCP:   number; }

export interface S2500Competencia {
  perRef: string;
  vrBcFGTS: number;
  vrBcCP: number;
  aposentadoriaEspecial?: boolean;
}

export interface S2500Data {
  // Reconhecimentos e reintegração (infoVinc)
  reintegrado?: string;      // "S"/"N"
  reconhCateg?: string;      // "S"/"N"
  reconhNatAtiv?: string;    // "S"/"N"
  reconhMtvDeslig?: string;  // "S"/"N"

  // Consolidação dos Valores (infoCons)
  iniProc?: string;          // Início do processo (AAAA-MM)
  fimProc?: string;          // Fim do processo (AAAA-MM)
  repercussao?: string;      // Repercussão do processo (1-9)
  indIndenSD?: string;       // Indicativo indenização seguro-desemprego ("S"/"N")
  indIndenAbono?: string;    // Indicativo indenização abono salarial ("S"/"N")

  // Observação
  obsProc?: string;

  // Direct worker fields (new escrituração)
  cpfTrab?: string;
  nmTrab?: string;
  dtNascto?: string;
  nis?: string;
  matricula?: string;
  reconhecimentoVinculo?: string;
  categoriaEmpregado?: string;

  // Origin / process
  nrProc?: string;
  origem?: string;           // "1"-"7" direct code OR legacy text
  origemCode?: string;       // explicit direct code (alias)

  // Vínculo
  dtAdmOrig?: string;
  dtDeslig?: string;
  tpContr?: string;          // direct code OR legacy text
  mtvDeslig?: string;        // direct code (2-digit) OR legacy text
  indAvPrev?: string;        // "1"/"2"/"3" OR legacy text

  // Tables (new)
  infoBCFGTS?: S2500BcFgts[];
  infoCPCalc?: S2500BcCp[];
  infoBCFGTSDec?: S2500BcFgts[];   // 13º salary FGTS base
  infoCPCalcDec?: S2500BcCp[];     // 13º salary CP base
  infoAgNocivo?: { grauExposicao: string }; // Grau de Exposição a Agentes Nocivos

  // Legacy combined table
  competencias?: S2500Competencia[];

  // Control
  indRetif?: string;         // "1" | "2" | "Original" | "Retificação"
  nrRec?: string;
  tpAmb?: string;
}

// ─── S-2501 input ──────────────────────────────────────────────────────────
export interface S2501CpMensal {
  perRef: string;
  brBasCP:  number;
  vrBcCP?:  number;  // alias
  vlrCPSeg: number;
  vrCPSeg?: number;  // alias
  vlrCPEmp: number;
  vrCPEmp?: number;  // alias
  vlrCPSat: number;
  vrCPSat?: number;  // alias
}

export interface S2501TribRow {
  perRef: string;       // "AAAA-MM"
  vrBcCP: string;       // base de cálculo mensal (string number)
  vrBcCPDec?: string;   // base de cálculo 13º salário (string number)
  codReceita: string;   // código de receita (e.g. "108251")
  valor: string;        // valor da contribuição mensal (string number)
}

export interface S2501Data {
  // Direct worker fields
  cpfTrab?: string;
  nmTrab?: string;

  // Process
  nrProc?: string;
  obsProc?: string;

  // Pagamento — dtPgto deve ser AAAA-MM (mês/ano de referência do pagamento)
  dtPgto?: string;

  // IR
  tpIR?: string;     // "1"-"4" or legacy text
  baseIR?: number;
  impDevido?: number;

  // CP Segurado
  cpMensal?: S2501CpMensal[];      // legacy field name
  infoCPMensal?: S2501CpMensal[];  // new field name
  infoCPDec?: S2501CpMensal[];     // 13º salary CP

  // Tributações por mês (código de receita, base, valor)
  tributacoes?: S2501TribRow[];

  // FGTS S-2501
  temFGTS?: boolean;
  dtArqBase?: string;
  percFGTS?: string;
  vrBcFGTS?: number;
  vrFGTS?: number;

  // Control
  indRetif?: string;
  nrRec?: string;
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

// Converts any date/month input to AAAA-MM (month reference for S-2501 dtPgto)
function toMonthRef(date: string): string {
  if (!date) return "";
  // Already AAAA-MM
  if (/^\d{4}-\d{2}$/.test(date)) return date;
  // MM/AAAA
  if (/^\d{2}\/\d{4}$/.test(date)) {
    const [m, y] = date.split("/");
    return `${y}-${m}`;
  }
  // DD/MM/AAAA — extract month/year
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(date)) {
    const [, m, y] = date.split("/");
    return `${y}-${m}`;
  }
  // AAAA-MM-DD — take first 7 chars
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date.slice(0, 7);
  return date;
}

// Parse Brazilian OR standard decimal strings
// Brazilian format: "1.234,56" (dot = thousands, comma = decimal)
// Standard format:  "1234.56"  (period = decimal)
function parseBr(s: string): number {
  const str = String(s ?? "0").trim();
  if (!str) return 0;
  // If has comma → Brazilian format: strip dots (thousands sep) then replace comma with period
  if (str.includes(",")) {
    return parseFloat(str.replace(/\./g, "").replace(",", ".")) || 0;
  }
  // No comma → already standard format (period is decimal separator)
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

// Accepts direct code ("1"-"7") or legacy text
function origemCode(origem: string | undefined): string {
  if (!origem) return "1";
  if (/^[1-7]$/.test(origem)) return origem;
  if (origem.includes("CCP") || origem.includes("NINTER") || origem.includes("Extrajudicial")) return "3";
  if (origem.includes("TAC")) return "4";
  if (origem.includes("PERT")) return "2";
  if (origem.includes("rescis") || origem.includes("Rescis")) return "5";
  return "1";
}

// Accepts direct code ("1"-"13"...) or legacy text
function tpContrCode(tipo: string | undefined): string {
  if (!tipo) return "1";
  if (/^\d+$/.test(tipo)) return tipo;
  const map: Record<string, string> = {
    "Prazo indeterminado": "1", "Prazo determinado": "2",
    "Trabalho temporário": "3", "Avulso": "4",
    "Doméstico": "5", "Aprendiz": "6", "Intermitente": "7",
  };
  return map[tipo] ?? "1";
}

// Accepts direct 2-digit code or legacy text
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

// Accepts direct code or legacy text
function avPrevCode(aviso: string | undefined): string {
  if (!aviso) return "3";
  if (/^[1-4]$/.test(aviso)) return aviso;
  if (aviso === "Trabalhado") return "1";
  if (aviso === "Indenizado") return "2";
  return "3";
}

function tpIRCode(tipo: string | undefined): string {
  if (!tipo) return "1";
  if (/^[1-4]$/.test(tipo)) return tipo;
  const map: Record<string, string> = {
    "RRA": "1", "Competência": "2", "Exclusiva": "3", "Isenta": "4",
  };
  return map[tipo] ?? "1";
}

// ─── S-2500 — evtProCTrab ──────────────────────────────────────────────────
export function generateS2500Xml(
  transmission: Transmission,
  employees: Employee[],
  s2500?: S2500Data,
): string {
  const cnpj    = cleanCnpj(transmission.cnpjEmpregador);
  const tpAmb   = (s2500?.tpAmb ?? transmission.ambiente) === "producao" ? "1" : "2";
  const indRetif = (s2500?.indRetif === "Retificação" || s2500?.indRetif === "2") ? "2" : "1";
  const nrRec    = s2500?.nrRec ?? "";
  const nrProc   = s2500?.nrProc ?? "";
  const origem   = origemCode(s2500?.origemCode ?? s2500?.origem);

  // Resolve infoBCFGTS: prefer new separate tables, else use competencias
  const bcFGTSRows: S2500BcFgts[] = s2500?.infoBCFGTS?.length
    ? s2500.infoBCFGTS
    : (s2500?.competencias ?? []).map(c => ({ perRef: c.perRef, vrBcFGTS: c.vrBcFGTS }));

  const bcCPRows: S2500BcCp[] = s2500?.infoCPCalc?.length
    ? s2500.infoCPCalc
    : (s2500?.competencias ?? []).map(c => ({ perRef: c.perRef, vrBcCP: c.vrBcCP }));

  // Worker may come from direct fields (new escrituração) or employees list
  const workerList = employees.length > 0 ? employees : [null];

  const eventosXml = workerList.map((emp, idx) => {
    const nrEvt = `EVT${String(idx + 1).padStart(4, "0")}`;

    const cpfTrab  = s2500?.cpfTrab ? cleanCpf(s2500.cpfTrab) : (emp ? cleanCpf(emp.cpf) : "");
    const nmTrab   = s2500?.nmTrab ?? (emp?.nome ?? "");
    const dtNascto = toIsoDate(s2500?.dtNascto ?? "");
    const nis      = s2500?.nis ?? "";
    const dtAdm    = toIsoDate(s2500?.dtAdmOrig ?? (emp?.dataAdmissao ?? ""));
    const dtDeslig = toIsoDate(s2500?.dtDeslig ?? (emp?.dataDesligamento ?? ""));
    const tpContr  = tpContrCode(s2500?.tpContr ?? (emp?.cargo ?? undefined));
    const mtvDeslig = mtvDesligCode(s2500?.mtvDeslig ?? (emp?.motivoDesligamento ?? undefined));
    const indAvPrev = avPrevCode(s2500?.indAvPrev ?? (emp?.avisosPrevios ?? undefined));
    const matricula = s2500?.matricula ?? (emp?.matricula ?? "000000");
    const reconhVinculo = s2500?.reconhecimentoVinculo === "S" ? "S" : "N";

    // infoAgNocivo — grau de exposição a agentes nocivos (aposentadoria especial)
    const grau = s2500?.infoAgNocivo?.grauExposicao?.trim();
    const infoAgNocivoXml = grau && ["1","2","3"].includes(grau)
      ? `\n          <infoAgNocivo>\n            <grauExposicao>${grau}</grauExposicao>\n          </infoAgNocivo>`
      : "";

    const infoBCFGTSXml = bcFGTSRows.length > 0
      ? `\n          <infoBCFGTS>\n` +
        bcFGTSRows.map(c => `            <periodoApuracao>
              <perRef>${competenciaToPerRef(c.perRef)}</perRef>
              <vrBcFGTS>${fmtVal(c.vrBcFGTS)}</vrBcFGTS>${c.vrBcFGTSSEFIP ? `
              <vrBcFGTSSEFIP>${fmtVal(c.vrBcFGTSSEFIP)}</vrBcFGTSSEFIP>` : ""}${c.vrBcFGTSeSocial ? `
              <vrBcFGTSeSocial>${fmtVal(c.vrBcFGTSeSocial)}</vrBcFGTSeSocial>` : ""}
            </periodoApuracao>`).join("\n") +
        `\n          </infoBCFGTS>`
      : "";

    const bcFGTSDecRows: S2500BcFgts[] = s2500?.infoBCFGTSDec ?? [];
    const infoBCFGTSDecXml = bcFGTSDecRows.length > 0
      ? `\n          <infoBCFGTSDec>\n` +
        bcFGTSDecRows.map(c => `            <periodoApuracao>
              <perRef>${competenciaToPerRef(c.perRef)}</perRef>
              <vrBcFGTS>${fmtVal(c.vrBcFGTS)}</vrBcFGTS>
            </periodoApuracao>`).join("\n") +
        `\n          </infoBCFGTSDec>`
      : "";

    const infoCPXml = bcCPRows.length > 0
      ? `\n          <infoCPCalc>\n` +
        bcCPRows.map(c => `            <periodoApuracao>
              <perRef>${competenciaToPerRef(c.perRef)}</perRef>
              <vrBcCP>${fmtVal(c.vrBcCP)}</vrBcCP>
            </periodoApuracao>`).join("\n") +
        `\n          </infoCPCalc>`
      : "";

    const bcCPDecRows: S2500BcCp[] = s2500?.infoCPCalcDec ?? [];
    const infoCPDecXml = bcCPDecRows.length > 0
      ? `\n          <infoCPCalcDec>\n` +
        bcCPDecRows.map(c => `            <periodoApuracao>
              <perRef>${competenciaToPerRef(c.perRef)}</perRef>
              <vrBcCP>${fmtVal(c.vrBcCP)}</vrBcCP>
            </periodoApuracao>`).join("\n") +
        `\n          </infoCPCalcDec>`
      : "";

    const retifXml = indRetif === "2" && nrRec
      ? `\n            <nrRec>${nrRec}</nrRec>` : "";

    return `    <evento Id="${nrEvt}">
      <eSocial xmlns="http://www.esocial.gov.br/schema/evt/evtProCTrab/v03_01_00">
        <evtProCTrab Id="${nrEvt}">
          <ideEvento>
            <indRetif>${indRetif}</indRetif>${retifXml}
            <tpAmb>${tpAmb}</tpAmb>
            <procEmi>1</procEmi>
            <verProc>1.0</verProc>
          </ideEvento>
          <ideEmpregador>
            <tpInsc>1</tpInsc>
            <nrInsc>${cnpj}</nrInsc>
          </ideEmpregador>
          <ideProcesso>
            <nrProc>${nrProc || nrEvt}</nrProc>
            <origem>${origem}</origem>
            ${s2500?.obsProc ? `<obs>${s2500.obsProc}</obs>` : ""}
          </ideProcesso>
          <dadosProcTrab>
            <cpfTrab>${cpfTrab}</cpfTrab>
            <nmTrab>${nmTrab}</nmTrab>
            ${dtNascto ? `<dtNascto>${dtNascto}</dtNascto>` : ""}
            ${nis ? `<nis>${nis}</nis>` : ""}
            <infoVinc>
              <tpInsc>1</tpInsc>
              <nrInsc>${cnpj}</nrInsc>
              ${matricula ? `<matricula>${matricula}</matricula>` : ""}
              <tpContr>${tpContr}</tpContr>
              ${dtAdm ? `<dtAdm>${dtAdm}</dtAdm>` : ""}
              ${dtDeslig ? `<dtDeslig>${dtDeslig}</dtDeslig>` : ""}
              <mtvDeslig>${mtvDeslig}</mtvDeslig>
              <indAvPrev>${indAvPrev}</indAvPrev>
              <reconhVinculo>${reconhVinculo}</reconhVinculo>
              ${s2500?.reintegrado === "S" ? "<reintegrado>S</reintegrado>" : ""}
              ${s2500?.reconhCateg === "S" ? "<reconhCateg>S</reconhCateg>" : ""}
              ${s2500?.reconhNatAtiv === "S" ? "<reconhNatAtiv>S</reconhNatAtiv>" : ""}
              ${s2500?.reconhMtvDeslig === "S" ? "<reconhMtvDeslig>S</reconhMtvDeslig>" : ""}
            </infoVinc>${s2500?.iniProc && s2500?.fimProc ? `
            <infoCons>
              <tpInscEstab>1</tpInscEstab>
              <nrInscEstab>${cnpj}</nrInscEstab>
              <iniProc>${s2500.iniProc}</iniProc>
              <fimProc>${s2500.fimProc}</fimProc>
              ${s2500.repercussao ? `<repercProc>${s2500.repercussao}</repercProc>` : ""}
              ${s2500.indIndenSD === "S" ? "<indIndenSD>S</indIndenSD>" : ""}
              ${s2500.indIndenAbono === "S" ? "<indIndenAbono>S</indIndenAbono>" : ""}
            </infoCons>` : ""}${infoAgNocivoXml}${infoBCFGTSXml}${infoBCFGTSDecXml}${infoCPXml}${infoCPDecXml}
          </dadosProcTrab>
        </evtProCTrab>
      </eSocial>
    </evento>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<eSocial xmlns="http://www.esocial.gov.br/schema/lote/eventos/envio/v01_01_00">
  <envioLoteEventos grupo="1">
    <ideEmpregador>
      <tpInsc>1</tpInsc>
      <nrInsc>${cnpj}</nrInsc>
    </ideEmpregador>
    <ideTransmissor>
      <tpInsc>1</tpInsc>
      <nrInsc>${cnpj}</nrInsc>
    </ideTransmissor>
    <eventos>
${eventosXml}
    </eventos>
  </envioLoteEventos>
</eSocial>`;
}

// ─── S-2501 — evtCP ────────────────────────────────────────────────────────
export function generateS2501Xml(
  transmission: Transmission,
  employees: Employee[],
  s2501?: S2501Data,
): string {
  const cnpj     = cleanCnpj(transmission.cnpjEmpregador);
  const tpAmb    = transmission.ambiente === "producao" ? "1" : "2";
  const indRetif = (s2501?.indRetif === "Retificação" || s2501?.indRetif === "2") ? "2" : "1";
  const nrRec    = s2501?.nrRec ?? "";
  const nrProc   = s2501?.nrProc ?? "";
  // dtPgto must be AAAA-MM (month reference, not a full date)
  const dtPgto   = toMonthRef(s2501?.dtPgto ?? new Date().toISOString().slice(0, 7));
  const tpIR     = tpIRCode(s2501?.tpIR);
  const baseIR   = s2501?.baseIR ?? 0;
  const impDevido = s2501?.impDevido ?? 0;
  const hasIR    = !!(s2501?.tpIR);

  // Resolve CP mensal: prefer new name, else legacy
  const cpMensal: S2501CpMensal[] = (s2501?.infoCPMensal ?? s2501?.cpMensal ?? []);
  const cpDec: S2501CpMensal[] = s2501?.infoCPDec ?? [];
  const tributacoes: S2501TribRow[] = s2501?.tributacoes ?? [];

  // Build infoCPMensal entries from cpMensal array (legacy structured data)
  // OR from tributacoes rows (spreadsheet import: one row per month per código de receita,
  // grouped by perRef so each competência yields exactly one <infoCPMensal> entry with summed values)
  let cpMensalEntries: string[];
  let cpDecFromTribs: string[] = [];

  if (cpMensal.length > 0) {
    cpMensalEntries = cpMensal.map(c => `                <infoCPMensal>
                  <perRef>${competenciaToPerRef(c.perRef)}</perRef>
                  <brBasCP>${fmtVal(c.brBasCP ?? c.vrBcCP ?? 0)}</brBasCP>
                  <vlrCPSeg>${fmtVal(c.vlrCPSeg ?? c.vrCPSeg ?? 0)}</vlrCPSeg>
                  <vlrCPEmp>${fmtVal(c.vlrCPEmp ?? c.vrCPEmp ?? 0)}</vlrCPEmp>
                  <vlrCPSat>${fmtVal(c.vlrCPSat ?? c.vrCPSat ?? 0)}</vlrCPSat>
                </infoCPMensal>`);
  } else {
    // Group by perRef — one <infoCPMensal> per competência with summed valores
    const tribByPerRef = new Map<string, S2501TribRow[]>();
    for (const t of tributacoes) {
      const k = t.perRef;
      if (!tribByPerRef.has(k)) tribByPerRef.set(k, []);
      tribByPerRef.get(k)!.push(t);
    }
    const sortedPeriods = [...tribByPerRef.keys()].sort();

    cpMensalEntries = sortedPeriods.map(perRef => {
      const rows = tribByPerRef.get(perRef)!;
      const brBasCP  = parseBr(rows[0].vrBcCP);
      const vlrTotal = rows.reduce((s, r) => s + parseBr(r.valor), 0);
      return `                <infoCPMensal>
                  <perRef>${competenciaToPerRef(perRef)}</perRef>
                  <brBasCP>${fmtVal(brBasCP)}</brBasCP>
                  <vlrCPSeg>${fmtVal(vlrTotal)}</vlrCPSeg>
                  <vlrCPEmp>0.00</vlrCPEmp>
                  <vlrCPSat>0.00</vlrCPSat>
                </infoCPMensal>`;
    });

    // Build <infoCPDec> from tributacoes when vrBcCPDec is present and > 0
    cpDecFromTribs = sortedPeriods
      .filter(perRef => {
        const rows = tribByPerRef.get(perRef)!;
        return rows.some(r => parseBr(r.vrBcCPDec ?? "0") > 0);
      })
      .map(perRef => {
        const rows = tribByPerRef.get(perRef)!;
        const brBasCPDec = parseBr(rows[0].vrBcCPDec ?? "0");
        return `                <infoCPDec>
                  <perRef>${competenciaToPerRef(perRef)}</perRef>
                  <brBasCP>${fmtVal(brBasCPDec)}</brBasCP>
                  <vlrCPSeg>0.00</vlrCPSeg>
                  <vlrCPEmp>0.00</vlrCPEmp>
                  <vlrCPSat>0.00</vlrCPSat>
                </infoCPDec>`;
      });
  }

  const cpMensalXml = cpMensalEntries.join("\n");

  // Prefer manually entered cpDec; fall back to auto-generated from tributacoes
  const cpDecEntries = cpDec.length > 0
    ? cpDec.map(c => `                <infoCPDec>
                  <perRef>${competenciaToPerRef(c.perRef)}</perRef>
                  <brBasCP>${fmtVal(c.brBasCP ?? c.vrBcCP ?? 0)}</brBasCP>
                  <vlrCPSeg>${fmtVal(c.vlrCPSeg ?? c.vrCPSeg ?? 0)}</vlrCPSeg>
                  <vlrCPEmp>${fmtVal(c.vlrCPEmp ?? c.vrCPEmp ?? 0)}</vlrCPEmp>
                  <vlrCPSat>${fmtVal(c.vlrCPSat ?? c.vrCPSat ?? 0)}</vlrCPSat>
                </infoCPDec>`)
    : cpDecFromTribs;
  const cpDecXml = cpDecEntries.join("\n");

  const retifXml = indRetif === "2" && nrRec
    ? `\n            <nrRec>${nrRec}</nrRec>` : "";

  // FGTS block for S-2501
  const fgtsXml = s2501?.temFGTS && s2501?.dtArqBase
    ? `
              <infoFGTS>
                <dtArqBase>${s2501.dtArqBase}</dtArqBase>
                <percFGTS>${s2501.percFGTS ?? "8"}</percFGTS>
                <vrBcFGTS>${fmtVal(s2501.vrBcFGTS ?? 0)}</vrBcFGTS>
                <vrFGTS>${fmtVal(s2501.vrFGTS ?? 0)}</vrFGTS>
              </infoFGTS>`
    : "";

  const workerList = employees.length > 0 ? employees : [null];

  const eventosXml = workerList.map((emp, idx) => {
    const nrEvt   = `EVT${String(idx + 1).padStart(4, "0")}`;
    const cpfTrab = s2501?.cpfTrab ? cleanCpf(s2501.cpfTrab) : (emp ? cleanCpf(emp.cpf) : "");
    const nmTrab  = s2501?.nmTrab ?? (emp?.nome ?? "");

    return `    <evento Id="${nrEvt}">
      <eSocial xmlns="http://www.esocial.gov.br/schema/evt/evtCP/v03_01_00">
        <evtCP Id="${nrEvt}">
          <ideEvento>
            <indRetif>${indRetif}</indRetif>${retifXml}
            <tpAmb>${tpAmb}</tpAmb>
            <procEmi>1</procEmi>
            <verProc>1.0</verProc>
          </ideEvento>
          <ideEmpregador>
            <tpInsc>1</tpInsc>
            <nrInsc>${cnpj}</nrInsc>
          </ideEmpregador>
          <ideProcesso>
            <nrProc>${nrProc || nrEvt}</nrProc>
            ${s2501?.obsProc ? `<obs>${s2501.obsProc}</obs>` : ""}
          </ideProcesso>
          <infoCPTrab>
            <cpfTrab>${cpfTrab}</cpfTrab>
            <nmTrab>${nmTrab}</nmTrab>
            <infoPgtoTotGeral>
              <dtPgto>${dtPgto}</dtPgto>
            </infoPgtoTotGeral>
            <infoPgto>
              <dtPgto>${dtPgto}</dtPgto>
              ${hasIR ? `<infoIR>
                <tpIR>${tpIR}</tpIR>
                <baseIR>${fmtVal(baseIR)}</baseIR>
                <impDevido>${fmtVal(impDevido)}</impDevido>
              </infoIR>` : ""}
              ${cpMensalXml ? `<infoCPSeg>
                <dtPgto>${dtPgto}</dtPgto>
${cpMensalXml}
              </infoCPSeg>` : ""}
              ${cpDecXml ? `<infoCPDecSeg>
                <dtPgto>${dtPgto}</dtPgto>
${cpDecXml}
              </infoCPDecSeg>` : ""}${fgtsXml}
            </infoPgto>
          </infoCPTrab>
        </evtCP>
      </eSocial>
    </evento>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<eSocial xmlns="http://www.esocial.gov.br/schema/lote/eventos/envio/v01_01_00">
  <envioLoteEventos grupo="2">
    <ideEmpregador>
      <tpInsc>1</tpInsc>
      <nrInsc>${cnpj}</nrInsc>
    </ideEmpregador>
    <ideTransmissor>
      <tpInsc>1</tpInsc>
      <nrInsc>${cnpj}</nrInsc>
    </ideTransmissor>
    <eventos>
${eventosXml}
    </eventos>
  </envioLoteEventos>
</eSocial>`;
}
