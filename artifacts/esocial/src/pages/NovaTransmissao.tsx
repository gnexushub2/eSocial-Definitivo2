import React, { useState, useEffect, useRef } from "react";
import { useLocation, Link, useSearch } from "wouter";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import {
  useListCertificates, getListCertificatesQueryKey,
  useCreateTransmission,
  getListTransmissionsQueryKey, getGetDashboardSummaryQueryKey, getGetRecentTransmissionsQueryKey,
  useListProcessForms, getListProcessFormsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ArrowLeft, ShieldCheck, Check, Search, FileText, Upload, Trash2,
  AlertTriangle, CheckCircle2, Plus, ArrowRight, Send, User, Download,
  Info,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useIbgeEstados, useIbgeMunicipios } from "@/hooks/useIbgeMunicipios";

const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, "");
const STEPS = ["Identificação", "Localizar Processo", "Escrituração", "Certificado"];

// ─── Planilha de Referência — Repercussões Tributárias ────────────────────────
function downloadPlanilhaRepercussoes() {
  const repercussoes = [
    {
      "Código": "1",
      "Descrição": "Decisão com repercussão tributária e/ou FGTS com rendimentos informados em S-2501",
      "Base CP Mensal (infoCPCalc)": "Informar",
      "Base CP 13° Salário (infoCPCalcDec)": "Informar se houver",
      "Base FGTS (infoBCFGTS)": "Informar",
      "Base FGTS 13° (infoBCFGTSDec)": "Informar se houver",
      "Declaração IR": "Informar no S-2501 (infoIR)",
      "S-2501 Obrigatório": "SIM",
      "Aposentadoria Especial (grauExposicao)": "Informar se houver",
    },
    {
      "Código": "2",
      "Descrição": "Decisão sem repercussão tributária ou FGTS",
      "Base CP Mensal (infoCPCalc)": "Não informar",
      "Base CP 13° Salário (infoCPCalcDec)": "Não informar",
      "Base FGTS (infoBCFGTS)": "Não informar",
      "Base FGTS 13° (infoBCFGTSDec)": "Não informar",
      "Declaração IR": "Não se aplica",
      "S-2501 Obrigatório": "NÃO",
      "Aposentadoria Especial (grauExposicao)": "Não se aplica",
    },
    {
      "Código": "3",
      "Descrição": "Decisão com repercussão exclusiva para declaração de rendimentos para fins de Imposto de Renda com rendimentos informados em S-2501",
      "Base CP Mensal (infoCPCalc)": "Não informar",
      "Base CP 13° Salário (infoCPCalcDec)": "Não informar",
      "Base FGTS (infoBCFGTS)": "Não informar",
      "Base FGTS 13° (infoBCFGTSDec)": "Não informar",
      "Declaração IR": "Informar no S-2501 (infoIR)",
      "S-2501 Obrigatório": "SIM",
      "Aposentadoria Especial (grauExposicao)": "Não se aplica",
    },
    {
      "Código": "4",
      "Descrição": "Decisão com repercussão exclusiva para declaração de rendimentos para fins de Imposto de Renda com pagamento através de depósito judicial",
      "Base CP Mensal (infoCPCalc)": "Não informar",
      "Base CP 13° Salário (infoCPCalcDec)": "Não informar",
      "Base FGTS (infoBCFGTS)": "Não informar",
      "Base FGTS 13° (infoBCFGTSDec)": "Não informar",
      "Declaração IR": "Pagamento via depósito judicial (não usa S-2501)",
      "S-2501 Obrigatório": "NÃO",
      "Aposentadoria Especial (grauExposicao)": "Não se aplica",
    },
    {
      "Código": "5",
      "Descrição": "Decisão com repercussão tributária e/ou FGTS com pagamento através de depósito judicial",
      "Base CP Mensal (infoCPCalc)": "Informar",
      "Base CP 13° Salário (infoCPCalcDec)": "Informar se houver",
      "Base FGTS (infoBCFGTS)": "Informar",
      "Base FGTS 13° (infoBCFGTSDec)": "Informar se houver",
      "Declaração IR": "Pagamento via depósito judicial (não usa S-2501)",
      "S-2501 Obrigatório": "NÃO",
      "Aposentadoria Especial (grauExposicao)": "Informar se houver",
    },
  ];

  const camposPorPeriodo = [
    { "Elemento XML": "perRef",           "Campo no Sistema": "Período de referência",       "Formato": "AAAA-MM",  "Obrigatório (rep. 1 ou 5)": "Sim" },
    { "Elemento XML": "vrBcCP",           "Campo no Sistema": "Bc. CP Remuneração mensal",   "Formato": "R$ 0,00",  "Obrigatório (rep. 1 ou 5)": "Sim" },
    { "Elemento XML": "vrBcCPDec",        "Campo no Sistema": "Bc. CP 13° salário",          "Formato": "R$ 0,00",  "Obrigatório (rep. 1 ou 5)": "Quando houver" },
    { "Elemento XML": "vrBcFGTS",         "Campo no Sistema": "Bc. FGTS",                    "Formato": "R$ 0,00",  "Obrigatório (rep. 1 ou 5)": "Sim" },
    { "Elemento XML": "vrBcFGTSSEFIP",    "Campo no Sistema": "Bc. FGTS declarado só SEFIP", "Formato": "R$ 0,00",  "Obrigatório (rep. 1 ou 5)": "Quando houver" },
    { "Elemento XML": "vrBcFGTSeSocial",  "Campo no Sistema": "Bc. FGTS eSocial anterior",  "Formato": "R$ 0,00",  "Obrigatório (rep. 1 ou 5)": "Quando houver" },
    { "Elemento XML": "vrBcFGTSDec",      "Campo no Sistema": "Bc. FGTS 13° salário",        "Formato": "R$ 0,00",  "Obrigatório (rep. 1 ou 5)": "Quando houver" },
  ];

  const aposentadoriaEspecial = [
    { "grauExposicao": "1", "Descrição": "Aposentadoria especial após 15 anos de trabalho sob condições especiais",  "Elemento XML": "infoAgNocivo > grauExposicao" },
    { "grauExposicao": "2", "Descrição": "Aposentadoria especial após 20 anos de trabalho sob condições especiais",  "Elemento XML": "infoAgNocivo > grauExposicao" },
    { "grauExposicao": "3", "Descrição": "Aposentadoria especial após 25 anos de trabalho sob condições especiais",  "Elemento XML": "infoAgNocivo > grauExposicao" },
  ];

  const wb = XLSX.utils.book_new();

  const ws1 = XLSX.utils.json_to_sheet(repercussoes);
  ws1["!cols"] = [
    { wch: 8 }, { wch: 80 }, { wch: 28 }, { wch: 32 }, { wch: 22 }, { wch: 30 }, { wch: 48 }, { wch: 20 }, { wch: 36 },
  ];
  XLSX.utils.book_append_sheet(wb, ws1, "Repercussões S-2500");

  const ws2 = XLSX.utils.json_to_sheet(camposPorPeriodo);
  ws2["!cols"] = [{ wch: 20 }, { wch: 35 }, { wch: 12 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, ws2, "Campos por Período");

  const ws3 = XLSX.utils.json_to_sheet(aposentadoriaEspecial);
  ws3["!cols"] = [{ wch: 16 }, { wch: 70 }, { wch: 32 }];
  XLSX.utils.book_append_sheet(wb, ws3, "Aposentadoria Especial");

  XLSX.writeFile(wb, "Repercussoes_Tributarias_eSocial_S2500.xlsx");
}

// ─── Types ────────────────────────────────────────────────────────────────────
interface BcBase extends Record<string, string> {
  perRef: string;        // Competência (AAAA-MM)
  vrBcCP: string;        // Base CP remuneração mensal
  vrBcCPDec: string;     // Base CP 13º salário
  grauExposicao: string; // Grau de Exposição (1/2/3 ou vazio)
  vrBcFGTS: string;      // Base FGTS
}
interface D25 {
  indRetif: string; nrRec: string; procEmi: string; verProc: string;
  tpInsc: string; nrInsc: string; nrProc: string; origem: string;
  obsProc: string;
  // infoProcJud (obrigatório para origem 1 ou 3)
  dtSent: string; ufVara: string; codMunic: string; idVara: string;
  // infoCCP (obrigatório para origem 2 — CCP/NINTER)
  dtCCP: string; tpCCP: string; cnpjCCP: string;
  cpfTrab: string; nmTrab: string; dtNascto: string; nis: string;
  // infoContr
  matricula: string; tpContr: string; dtAdm: string; dtDeslig: string;
  mtvDeslig: string; indAvPrev: string; reconhVinculo: string;
  reintegrado: string; reconhCateg: string; reconhNatAtiv: string; reconhMtvDeslig: string;
  // infoCompl/remuneracao (obrigatório quando tpContr≠6 e tpRegTrab=1)
  vrSalFx: string; undSalFixo: string;
  // infoCompl/infoVinc
  tpRegTrab: string; tpRegPrev: string; codCateg: string;
  // ideEstab/infoVlr (era infoCons)
  iniProc: string; fimProc: string; repercussao: string;
  indIndenSD: boolean; indIndenAbono: boolean;
  // Bases de Cálculo unificadas
  bcBases: BcBase[];
}
type CpRow = { perRef: string; vrBcCP: string; vrCPSeg: string; vrCPEmp: string; vrCPSat: string };
type TribRow = { perRef: string; vrBcCP: string; vrBcCPDec: string; codReceita: string; valor: string };
interface D25o1 {
  indRetif: string; nrRec: string; procEmi: string; verProc: string;
  tpInsc: string; nrInsc: string; nrProc: string;
  obsProc: string;
  cpfTrab: string; nmTrab: string;
  dtPgto: string;
  temIR: boolean; tpIR: string; baseIR: string; impDevido: string;
  temCP: boolean;
  cpMensal: CpRow[];
  cpDec:    CpRow[];
  temFGTS: boolean; dtArqBase: string; percFGTS: string; vrBcFGTS: string; vrFGTS: string;
  tributacoes: TribRow[];
}

const D25_DEF: D25 = {
  indRetif: "1", nrRec: "", procEmi: "1", verProc: "S-010-LO3-PR-1.0",
  tpInsc: "1", nrInsc: "", nrProc: "", origem: "1", obsProc: "",
  dtSent: "", ufVara: "", codMunic: "", idVara: "",
  dtCCP: "", tpCCP: "1", cnpjCCP: "",
  cpfTrab: "", nmTrab: "", dtNascto: "", nis: "",
  matricula: "", tpContr: "1", dtAdm: "", dtDeslig: "",
  mtvDeslig: "02", indAvPrev: "1", reconhVinculo: "N",
  reintegrado: "N", reconhCateg: "N", reconhNatAtiv: "N", reconhMtvDeslig: "N",
  vrSalFx: "", undSalFixo: "5",
  tpRegTrab: "1", tpRegPrev: "1", codCateg: "",
  iniProc: "", fimProc: "", repercussao: "3", indIndenSD: false, indIndenAbono: false,
  bcBases: [],
};
const D25O1_DEF: D25o1 = {
  indRetif: "1", nrRec: "", procEmi: "1", verProc: "S-010-LO3-PR-1.0",
  tpInsc: "1", nrInsc: "", nrProc: "",
  cpfTrab: "", nmTrab: "",
  dtPgto: "",
  temIR: false, tpIR: "1", baseIR: "", impDevido: "",
  obsProc: "",
  temCP: false, cpMensal: [], cpDec: [],
  temFGTS: false, dtArqBase: "", percFGTS: "8", vrBcFGTS: "", vrFGTS: "",
  tributacoes: [],
};

// ─── Mapping helpers ──────────────────────────────────────────────────────────
// Extract leading numeric code from strings like "01 — Foo" or "1 — Bar"
function _code(v: string): string | null {
  return v.match(/^(\d+)/)?.[1] ?? null;
}

function mapTpContr(v?: string | null): string {
  if (!v) return "1";
  const c = _code(v);
  // Aceita somente códigos 1-9 (situação do contrato S-2500)
  if (c && /^[1-9]$/.test(c)) return c;
  // Legado: rótulos textuais antigos → mapeamento para código de situação
  const legacy: Record<string, string> = {
    // Empregados → situação 1 (vínculo no eSocial, sem alteração, padrão)
    "Prazo indeterminado": "1", "Prazo determinado": "1",
    "Trabalho temporário": "1", "Avulso": "1", "Avulso portuário": "1",
    "Avulso não portuário": "1", "Doméstico": "1", "Aprendiz": "1",
    "Intermitente": "1", "Rural": "1",
    // Contribuinte individual / Diretor → situação 6 (TSVE)
    "Contribuinte individual": "6", "Contrib. Individual": "6",
    "Diretor": "6",
  };
  return legacy[v] ?? "1";
}
function mapMtvDeslig(v?: string | null): string {
  if (!v) return "99";
  const c = _code(v);
  if (c) return c.padStart(2, "0");
  // Legacy form values
  const legacy: Record<string, string> = {
    "Sem justa causa": "02", "Pedido de demissão": "11",
    "Rescisão indireta": "08", "Término contrato": "05",
    "Justa causa": "07", "Acordo": "34", "Outros": "99",
  };
  return legacy[v] ?? "99";
}
function mapAvPrev(v?: string | null): string {
  if (!v) return "3";
  const c = _code(v);
  if (c) return c;
  // Legacy form values
  if (v === "Trabalhado") return "1";
  if (v === "Indenizado") return "2";
  return "3"; // "Não houve" / fallback → Dispensado
}
function mapOrigem(v?: string | null): string {
  if (!v) return "1";
  const c = _code(v);
  // Aceita somente códigos 1-3 (TS_origem do XSD)
  if (c && /^[1-3]$/.test(c)) return c;
  // Legado: CCP e NINTER → 2
  if (v.includes("CCP") || v.includes("NINTER")) return "2";
  // Legado: Justiça Comum / Cível → 3
  if (/Comum|comum|Civil|civil/i.test(v)) return "3";
  // Qualquer outro texto (incluindo antigos 4-7) → judicial trabalhista (1)
  return "1";
}
function mapTpRegTrab(v?: string | null): string {
  if (!v) return "1";
  if (/^[123]$/.test(v)) return v;
  if (/estatut/i.test(v)) return "2";
  if (/especial/i.test(v)) return "3";
  return "1";
}
function mapTpRegPrev(v?: string | null): string {
  if (!v) return "1";
  if (/^[123]$/.test(v)) return v;
  if (/RPPS/i.test(v)) return "2";
  if (/pr[oó]prio/i.test(v)) return "3";
  return "1";
}

// Converte o JSON de "competenciaValores" preenchido na Etapa 5 do formulário do
// cliente (Formulario.tsx) para as linhas de Bases de Cálculo usadas na escrituração.
function parseCompetenciaValoresToBcBases(raw?: string | null): BcBase[] {
  if (!raw) return [];
  let parsed: Record<string, {
    baseCP?: string; baseCPDecimoTerceiro?: string;
    preencherFGTS?: boolean; baseFGTS?: string;
  }>;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  return Object.keys(parsed)
    .sort()
    .map(perRef => {
      const v = parsed[perRef];
      return {
        perRef,
        vrBcCP: v.baseCP ?? "",
        vrBcCPDec: v.baseCPDecimoTerceiro ?? "",
        grauExposicao: "",
        vrBcFGTS: v.preencherFGTS ? (v.baseFGTS ?? "") : "",
      };
    })
    .filter(row => row.vrBcCP || row.vrBcCPDec || row.vrBcFGTS);
}

// ─── UI helpers ───────────────────────────────────────────────────────────────
function StepIndicator({ current }: { current: number }) {
  return (
    <div className="flex items-center gap-0 mb-8 overflow-x-auto pb-2">
      {STEPS.map((label, i) => {
        const done = i < current; const active = i === current;
        return (
          <div key={i} className="flex items-center flex-1 last:flex-none min-w-0">
            <div className="flex flex-col items-center shrink-0">
              <div className={cn("h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold border-2 transition-colors",
                done ? "bg-primary border-primary text-primary-foreground" :
                active ? "bg-primary/10 border-primary text-primary" :
                "bg-muted border-border text-muted-foreground")}>
                {done ? <Check className="h-4 w-4" /> : i + 1}
              </div>
              <span className={cn("text-[10px] mt-1 text-center leading-tight max-w-[56px]",
                active ? "text-primary font-medium" : "text-muted-foreground")}>
                {label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={cn("flex-1 h-0.5 mx-1 mt-[-14px]", done ? "bg-primary" : "bg-border")} />
            )}
          </div>
        );
      })}
    </div>
  );
}

function Secao({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div className="bg-muted/50 px-4 py-2 border-b border-border flex items-center gap-2">
        <span className="text-[11px] font-bold text-muted-foreground bg-border/60 rounded px-1.5 py-0.5">{n}</span>
        <span className="text-sm font-semibold">{title}</span>
      </div>
      <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">{children}</div>
    </div>
  );
}

function Campo({ label, full, req, children }: { label: string; full?: boolean; req?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("space-y-1.5", full && "sm:col-span-2")}>
      <Label className="text-xs font-medium">{label}{req && <span className="text-destructive ml-0.5">*</span>}</Label>
      {children}
    </div>
  );
}

function Sel({ value, onChange, children, placeholder }: {
  value: string; onChange: (v: string) => void; children: React.ReactNode; placeholder?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-9 text-sm"><SelectValue placeholder={placeholder ?? "Selecione..."} /></SelectTrigger>
      <SelectContent>{children}</SelectContent>
    </Select>
  );
}

function FGTSBanner({ incidencia }: { incidencia?: string | null }) {
  if (!incidencia) return null;
  const isSem  = /sem/i.test(incidencia);
  const isDarf = /darf/i.test(incidencia);
  return (
    <div className={cn("mb-4 rounded-lg border px-4 py-3 flex items-start gap-3",
      isSem  ? "bg-amber-50 border-amber-200 dark:bg-amber-950/30 dark:border-amber-800" :
      isDarf ? "bg-red-50 border-red-200 dark:bg-red-950/30 dark:border-red-800" :
      "bg-blue-50 border-blue-200 dark:bg-blue-950/30 dark:border-blue-800")}>
      <AlertTriangle className={cn("h-4 w-4 mt-0.5 shrink-0",
        isSem ? "text-amber-600" : isDarf ? "text-red-600" : "text-blue-600")} />
      <div>
        <p className={cn("text-xs font-bold",
          isSem ? "text-amber-800 dark:text-amber-300" :
          isDarf ? "text-red-800 dark:text-red-300" : "text-blue-800 dark:text-blue-300")}>
          LEMBRETE — INCIDÊNCIA DE FGTS
        </p>
        <p className={cn("text-xs mt-0.5",
          isSem ? "text-amber-700 dark:text-amber-400" :
          isDarf ? "text-red-700 dark:text-red-400" : "text-blue-700 dark:text-blue-400")}>
          {incidencia}
        </p>
      </div>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" onClick={() => onChange(!checked)}
      className={cn("flex items-center gap-2 text-sm px-3 py-2 rounded-lg border transition-colors",
        checked ? "border-primary bg-primary/5 text-primary font-medium"
                : "border-border text-muted-foreground hover:border-primary/40")}>
      <div className={cn("h-4 w-7 rounded-full flex items-center transition-colors relative",
        checked ? "bg-primary" : "bg-muted")}>
        <div className={cn("h-3 w-3 rounded-full bg-white absolute transition-all shadow-sm",
          checked ? "left-3.5" : "left-0.5")} />
      </div>
      {label}
    </button>
  );
}

// Reusable period table with inline editing (import is handled by the unified importer above)
function PerTable<T extends Record<string, string>>({
  title, cols, rows, onChange,
}: {
  title: string;
  cols: { key: keyof T & string; label: string; placeholder?: string }[];
  rows: T[];
  onChange: (rows: T[]) => void;
}) {
  const addRow = () => {
    const empty: Record<string, string> = {};
    cols.forEach(c => { empty[c.key] = ""; });
    onChange([...rows, empty as T]);
  };

  return (
    <div className="sm:col-span-2 space-y-2">
      <div className="flex items-center justify-between">
        <Label className="text-xs font-medium text-muted-foreground uppercase">{title}</Label>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" onClick={addRow}>
            <Plus className="h-3 w-3" />Linha
          </Button>
          {rows.length > 0 && (
            <Button variant="ghost" size="sm" className="h-7 text-xs text-destructive hover:text-destructive gap-1" onClick={() => onChange([])}>
              <Trash2 className="h-3 w-3" />Limpar
            </Button>
          )}
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="rounded-md border border-dashed border-border/60 py-4 text-center text-xs text-muted-foreground">
          Nenhum período. Importe a planilha acima ou adicione linhas manualmente.
        </div>
      ) : (
        <div className="rounded-md border border-border overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-muted/30 border-b border-border">
                {cols.map(c => <th key={c.key} className="px-3 py-2 text-left font-medium text-muted-foreground">{c.label}</th>)}
                <th className="px-2 py-2 w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {rows.map((row, i) => (
                <tr key={i} className="hover:bg-muted/10">
                  {cols.map(c => (
                    <td key={c.key} className="px-2 py-1">
                      <Input value={row[c.key]} placeholder={c.placeholder}
                        onChange={e => onChange(rows.map((r, j) => j === i ? { ...r, [c.key]: e.target.value } : r))}
                        className="h-7 text-xs" />
                    </td>
                  ))}
                  <td className="px-2 py-1">
                    <button onClick={() => onChange(rows.filter((_, j) => j !== i))}
                      className="p-1 text-muted-foreground hover:text-destructive">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── S-2500 Escrituração ──────────────────────────────────────────────────────
function EscrituracaoS2500({ d25, set25 }: { d25: D25; set25: React.Dispatch<React.SetStateAction<D25>> }) {
  const u = <K extends keyof D25>(k: K, v: D25[K]) => set25(p => ({ ...p, [k]: v }));
  const { toast } = useToast();
  const basesFileRef = useRef<HTMLInputElement>(null);

  // IBGE — estados e municípios para preenchimento da vara judicial
  const { estados: ibgeEstados } = useIbgeEstados();
  const { municipios: ibgeMunicipios25, loading: ibgeMunic25Loading } = useIbgeMunicipios(d25.ufVara);

  // ── Import unificado de bases de cálculo ─────────────────────────────────
  function handleBasesImport(file: File) {
    function processData(data: string[][]) {
      const rawHeader = data[0] ?? [];
      const norm = (s: string) =>
        String(s).trim().toLowerCase()
          .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-z0-9]/g, "");           // strip ALL non-alphanumeric
      const header = rawHeader.map(norm);

      // Match exato ou prefixo — qualquer chave que seja prefixo do cabeçalho normalizado é aceita
      const col = (...keys: string[]) => {
        const nkeys = keys.map(norm);
        // 1) Exato
        for (const nk of nkeys) {
          const idx = header.indexOf(nk);
          if (idx >= 0) return idx;
        }
        // 2) Prefixo: cabeçalho começa com a chave
        for (const nk of nkeys) {
          if (!nk) continue;
          const idx = header.findIndex(h => h.startsWith(nk));
          if (idx >= 0) return idx;
        }
        // 3) Contém: cabeçalho contém a chave (≥8 chars para evitar falsos positivos)
        for (const nk of nkeys) {
          if (nk.length < 8) continue;
          const idx = header.findIndex(h => h.includes(nk));
          if (idx >= 0) return idx;
        }
        return -1;
      };

      // Nomes exatos da planilha-modelo + eSocial portal + aliases curtos
      const iPerRef  = col(
        "Competência (mês/ano)", "Competência", "Competencia",
        "perRef", "periodo", "mesano",
      );
      const iVrBcCP  = col(
        // nome exato planilha-modelo
        "Valor da base de cálculo da contribuição previdenciária sobre a remuneração mensal do trabalhador",
        // portal eSocial (sem "mensal do trabalhador")
        "Valor da base de cálculo da contribuição previdenciária sobre a remuneração",
        "vrBcCP", "bcCP", "base_cp_remuneracao", "base_cp",
      );
      const iVrBcCPDec = col(
        // nome exato planilha-modelo
        "Valor da base de cálculo da contribuição previdenciária sobre a remuneração do trabalhador referente ao 13º salário",
        // portal eSocial
        "Valor da base de cálculo da contribuição previdenciária sobre o 13º salário",
        "vrBcCPDec", "bcCPDec", "base_cp_dec",
      );
      const iGrau    = col(
        "Grau de Exposição a Agentes Nocivos",
        "grauExposicao", "grau", "agentesnocivos",
      );
      const iVrBcFGTS = col(
        // nome exato planilha-modelo (tem typo sem o "V" inicial — aceitar ambos)
        "Valor da base de cálculo de FGTS",
        "alor da base de cálculo de FGTS",
        "vrBcFGTS", "bcFGTS", "baseFGTS", "base_fgts",
      );

      if (iPerRef < 0) {
        toast({ title: "Coluna de competência não encontrada na planilha", variant: "destructive" });
        return;
      }

      const g = (row: string[], idx: number) => idx >= 0 ? String(row[idx] ?? "").trim() : "";
      const newBases: BcBase[] = [];

      for (const row of data.slice(1)) {
        if (!row.some(v => String(v).trim())) continue;
        const perRef = g(row, iPerRef);
        if (!perRef) continue;
        newBases.push({
          perRef,
          vrBcCP:        g(row, iVrBcCP),
          vrBcCPDec:     g(row, iVrBcCPDec),
          grauExposicao: g(row, iGrau),
          vrBcFGTS:      g(row, iVrBcFGTS),
        });
      }

      if (newBases.length === 0) {
        toast({ title: "Nenhuma competência reconhecida na planilha", variant: "destructive" });
        return;
      }
      set25(p => ({ ...p, bcBases: newBases }));
      toast({ title: `${newBases.length} competência(s) importada(s) com sucesso` });
    }

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext === "csv" || ext === "txt") {
      Papa.parse<string[]>(file, { skipEmptyLines: true, complete: res => processData(res.data as string[][]) });
    } else {
      const reader = new FileReader();
      reader.onload = e => {
        const wb = XLSX.read(new Uint8Array(e.target!.result as ArrayBuffer), { type: "array" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        processData(XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: "" }) as string[][]);
      };
      reader.readAsArrayBuffer(file);
    }
  }

  return (
    <div className="space-y-4">
      <Secao n="1" title="Identificação do Evento">
        <Campo label="Indicativo de Retificação" req>
          <Sel value={d25.indRetif} onChange={v => u("indRetif", v)}>
            <SelectItem value="1">1 — Original</SelectItem>
            <SelectItem value="2">2 — Retificação</SelectItem>
          </Sel>
        </Campo>
        {d25.indRetif === "2" && (
          <Campo label="Número do Recibo a Retificar" req>
            <Input value={d25.nrRec} onChange={e => u("nrRec", e.target.value)} placeholder="Ex: 1.2.000100000000000" className="h-9 text-sm" />
          </Campo>
        )}
        <Campo label="Processo de Emissão">
          <Sel value={d25.procEmi} onChange={v => u("procEmi", v)}>
            <SelectItem value="1">1 — Aplicativo do empregador</SelectItem>
            <SelectItem value="2">2 — Aplicativo governamental</SelectItem>
          </Sel>
        </Campo>
        <Campo label="Versão do Processo">
          <Input value={d25.verProc} onChange={e => u("verProc", e.target.value)} className="h-9 text-sm" />
        </Campo>
      </Secao>

      <Secao n="2" title="Identificação do Empregador">
        <Campo label="Tipo de Inscrição" req>
          <Sel value={d25.tpInsc} onChange={v => u("tpInsc", v)}>
            <SelectItem value="1">1 — CNPJ</SelectItem>
            <SelectItem value="2">2 — CPF</SelectItem>
          </Sel>
        </Campo>
        <Campo label="Número de Inscrição (CNPJ/CPF)" req>
          <Input value={d25.nrInsc} onChange={e => u("nrInsc", e.target.value)} placeholder="00.000.000/0000-00" className="h-9 text-sm" />
        </Campo>
      </Secao>

      <Secao n="3" title="Identificação do Processo">
        <Campo label="Número do Processo" req>
          <Input value={d25.nrProc} onChange={e => u("nrProc", e.target.value)} placeholder="Ex: 0001234-12.2023.5.01.0001" className="h-9 text-sm" />
        </Campo>
        <Campo label="Origem" req>
          <Sel value={d25.origem} onChange={v => u("origem", v)}>
            <SelectItem value="1">1 — Processo judicial trabalhista</SelectItem>
            <SelectItem value="2">2 — Demanda submetida à CCP ou ao NINTER</SelectItem>
            <SelectItem value="3">3 — Processo da Justiça Comum</SelectItem>
          </Sel>
        </Campo>
        <Campo label="Observação" full>
          <Input value={d25.obsProc} onChange={e => u("obsProc", e.target.value)} placeholder="Observação referente ao processo (opcional)" className="h-9 text-sm" />
        </Campo>
        {/* infoCCP — obrigatório quando origem = 2 (CCP ou NINTER) */}
        {d25.origem === "2" && (
          <>
            <Campo label="Data do acordo CCP/NINTER (dtCCP)" req>
              <Input type="date" value={d25.dtCCP} onChange={e => u("dtCCP", e.target.value)} className="h-9 text-sm" />
            </Campo>
            <Campo label="Tipo de CCP / NINTER (tpCCP)" req>
              <Sel value={d25.tpCCP} onChange={v => u("tpCCP", v)}>
                <SelectItem value="1">1 — CCP da empresa</SelectItem>
                <SelectItem value="2">2 — CCP do sindicato</SelectItem>
                <SelectItem value="3">3 — NINTER</SelectItem>
              </Sel>
            </Campo>
            <Campo label="CNPJ do sindicato / NINTER (cnpjCCP)" full>
              <Input value={d25.cnpjCCP} onChange={e => u("cnpjCCP", e.target.value)} placeholder="00.000.000/0000-00 — Obrigatório quando tpCCP=2 ou 3" className="h-9 text-sm" />
            </Campo>
          </>
        )}
        {/* infoProcJud — obrigatório quando origem = 1 ou 3 */}
        {(d25.origem === "1" || d25.origem === "3") && (
          <>
            <Campo label="Data da Sentença/Homologação" req>
              <Input type="date" value={d25.dtSent} onChange={e => u("dtSent", e.target.value)} className="h-9 text-sm" />
            </Campo>
            <Campo label="UF da Vara" req>
              <Select
                value={d25.ufVara || "__none__"}
                onValueChange={(v) => {
                  const sigla = v === "__none__" ? "" : v;
                  u("ufVara", sigla);
                  u("codMunic", ""); // reset município ao trocar UF
                }}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Estado..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Selecione o estado...</SelectItem>
                  {ibgeEstados.map((e) => (
                    <SelectItem key={e.sigla} value={e.sigla}>
                      {e.nome} ({e.sigla})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
            <Campo label="Município da Vara (IBGE)" req>
              <Select
                value={d25.codMunic || "__none__"}
                onValueChange={(v) => u("codMunic", v === "__none__" ? "" : v)}
                disabled={!d25.ufVara || ibgeMunic25Loading}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder={!d25.ufVara ? "Selecione o estado primeiro" : ibgeMunic25Loading ? "Carregando..." : "Selecione o município..."} />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  <SelectItem value="__none__">Selecione o município...</SelectItem>
                  {ibgeMunicipios25.map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>
                      {m.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {d25.codMunic && (
                <p className="text-xs text-muted-foreground mt-1">Código IBGE: {d25.codMunic}</p>
              )}
            </Campo>
            <Campo label="Identificação da Vara" req>
              <Input value={d25.idVara} onChange={e => u("idVara", e.target.value)} placeholder="Ex: 1ª Vara do Trabalho" className="h-9 text-sm" />
            </Campo>
          </>
        )}
      </Secao>

      <Secao n="4.1" title="Dados do Processo Trabalhista — Identificação do Trabalhador">
        <Campo label="CPF do Trabalhador" req>
          <Input value={d25.cpfTrab} onChange={e => u("cpfTrab", e.target.value)} placeholder="000.000.000-00" className="h-9 text-sm" />
        </Campo>
        <Campo label="Nome do Trabalhador" req>
          <Input value={d25.nmTrab} onChange={e => u("nmTrab", e.target.value)} className="h-9 text-sm" />
        </Campo>
        <Campo label="Data de Nascimento">
          <Input type="date" value={d25.dtNascto} onChange={e => u("dtNascto", e.target.value)} className="h-9 text-sm" />
        </Campo>
        <Campo label="NIS / PIS">
          <Input value={d25.nis} onChange={e => u("nis", e.target.value)} placeholder="000.00000.00-0" className="h-9 text-sm" />
        </Campo>
      </Secao>

      <Secao n="4.2" title="Dados do Processo Trabalhista — Informações do Vínculo">
        <Campo label="Tipo de Inscrição do Empregador">
          <Sel value={d25.tpInsc} onChange={v => u("tpInsc", v)}>
            <SelectItem value="1">1 — CNPJ</SelectItem>
            <SelectItem value="2">2 — CPF</SelectItem>
          </Sel>
        </Campo>
        <Campo label="CNPJ/CPF do Empregador">
          <Input value={d25.nrInsc} onChange={e => u("nrInsc", e.target.value)} className="h-9 text-sm" />
        </Campo>
        <Campo label="Matrícula">
          <Input value={d25.matricula} onChange={e => u("matricula", e.target.value)} placeholder="Opcional" className="h-9 text-sm" />
        </Campo>
        <Campo label="Tipo de Contrato — Situação no eSocial (tpContr)" req>
          <Sel value={d25.tpContr} onChange={v => u("tpContr", v)}>
            <SelectItem value="1">1 — Vínculo registrado no eSocial (sem alteração de datas)</SelectItem>
            <SelectItem value="2">2 — Vínculo registrado no eSocial (com alteração de data de admissão)</SelectItem>
            <SelectItem value="3">3 — Vínculo registrado no eSocial (com inclusão/alteração de data de desligamento)</SelectItem>
            <SelectItem value="4">4 — Vínculo registrado no eSocial (com alteração de admissão e desligamento)</SelectItem>
            <SelectItem value="5">5 — Reconhecimento de vínculo empregatício (não registrado no eSocial)</SelectItem>
            <SelectItem value="6">6 — Sem vínculo empregatício — TSVE (contribuinte individual, diretor, etc.)</SelectItem>
            <SelectItem value="7">7 — Vínculo formalizado em período anterior ao eSocial</SelectItem>
            <SelectItem value="8">8 — Responsabilidade indireta</SelectItem>
            <SelectItem value="9">9 — Unicidade contratual</SelectItem>
          </Sel>
        </Campo>
        <Campo label="Data de Admissão" req>
          <Input type="date" value={d25.dtAdm} onChange={e => u("dtAdm", e.target.value)} className="h-9 text-sm" />
        </Campo>
        <Campo label="Data de Desligamento">
          <Input type="date" value={d25.dtDeslig} onChange={e => u("dtDeslig", e.target.value)} className="h-9 text-sm" />
        </Campo>
        <Campo label="Motivo de Desligamento">
          <Sel value={d25.mtvDeslig} onChange={v => u("mtvDeslig", v)}>
            <SelectItem value="01">01 — Rescisão c/ justa causa — iniciativa do empregado (art. 482)</SelectItem>
            <SelectItem value="02">02 — Rescisão s/ justa causa — iniciativa do empregador</SelectItem>
            <SelectItem value="03">03 — Rescisão antecipada a termo — empregador</SelectItem>
            <SelectItem value="04">04 — Rescisão antecipada a termo — empregado</SelectItem>
            <SelectItem value="05">05 — Término contrato a prazo c/ aviso</SelectItem>
            <SelectItem value="06">06 — Término contrato a prazo s/ aviso</SelectItem>
            <SelectItem value="07">07 — Rescisão por justa causa — empregador</SelectItem>
            <SelectItem value="08">08 — Rescisão indireta (art. 483 CLT)</SelectItem>
            <SelectItem value="09">09 — Rescisão por culpa recíproca</SelectItem>
            <SelectItem value="10">10 — Falecimento do empregado</SelectItem>
            <SelectItem value="11">11 — Pedido de demissão s/ justa causa</SelectItem>
            <SelectItem value="12">12 — Término de contrato de aprendiz</SelectItem>
            <SelectItem value="34">34 — Acordo empregado/empregador (art. 484-A CLT)</SelectItem>
            <SelectItem value="99">99 — Outros</SelectItem>
          </Sel>
        </Campo>
        <Campo label="Indicativo de Aviso Prévio" req>
          <Sel value={d25.indAvPrev} onChange={v => u("indAvPrev", v)}>
            <SelectItem value="1">1 — Trabalhado</SelectItem>
            <SelectItem value="2">2 — Indenizado pelo empregador</SelectItem>
            <SelectItem value="3">3 — Dispensado do cumprimento</SelectItem>
          </Sel>
        </Campo>
        <Campo label="Reconhecimento de vínculo novo (não registrado no eSocial)?" req>
          <Sel value={d25.reconhVinculo} onChange={v => u("reconhVinculo", v)}>
            <SelectItem value="S">S — Sim (vínculo não estava no eSocial — infoCompl obrigatório)</SelectItem>
            <SelectItem value="N">N — Não (vínculo já registrado no eSocial / matrícula existe)</SelectItem>
          </Sel>
        </Campo>
        <Campo label="Trabalhador foi reintegrado?">
          <Sel value={d25.reintegrado} onChange={v => u("reintegrado", v)}>
            <SelectItem value="N">N — Não</SelectItem>
            <SelectItem value="S">S — Sim</SelectItem>
          </Sel>
        </Campo>
        <Campo label="Reconhec. de categoria diferente?">
          <Sel value={d25.reconhCateg} onChange={v => u("reconhCateg", v)}>
            <SelectItem value="N">N — Não</SelectItem>
            <SelectItem value="S">S — Sim</SelectItem>
          </Sel>
        </Campo>
        <Campo label="Reconhec. de natureza de atividade diferente?">
          <Sel value={d25.reconhNatAtiv} onChange={v => u("reconhNatAtiv", v)}>
            <SelectItem value="N">N — Não</SelectItem>
            <SelectItem value="S">S — Sim</SelectItem>
          </Sel>
        </Campo>
        <Campo label="Código da Categoria">
          <Input value={d25.codCateg} onChange={e => u("codCateg", e.target.value)} placeholder="Ex: 101" className="h-9 text-sm" />
        </Campo>
        {/* infoCompl — só emitido quando reconhVinculo=S (indContr=N: vínculo novo, não registrado no eSocial) */}
        {d25.tpContr !== "6" && d25.reconhVinculo === "S" && (
          <>
            <Campo label="Tipo de Regime Trabalhista" req>
              <Sel value={d25.tpRegTrab} onChange={v => u("tpRegTrab", v)}>
                <SelectItem value="1">1 — CLT</SelectItem>
                <SelectItem value="2">2 — Estatutário</SelectItem>
                <SelectItem value="3">3 — Legislação especial</SelectItem>
              </Sel>
            </Campo>
            <Campo label="Tipo de Regime Previdenciário" req>
              <Sel value={d25.tpRegPrev} onChange={v => u("tpRegPrev", v)}>
                <SelectItem value="1">1 — RGPS</SelectItem>
                <SelectItem value="2">2 — RPPS</SelectItem>
                <SelectItem value="3">3 — Regime Próprio de Previdência Social</SelectItem>
              </Sel>
            </Campo>
            {/* remuneracao — obrigatório para CLT (tpRegTrab=1) quando indContr=N */}
            {d25.tpRegTrab === "1" && (
              <>
                <Campo label="Salário base — vrSalFx" req>
                  <Input value={d25.vrSalFx} onChange={e => u("vrSalFx", e.target.value)} placeholder="Ex: 1500.00 — Obrigatório para CLT com vínculo novo" className="h-9 text-sm" type="number" step="0.01" min="0" />
                </Campo>
                <Campo label="Unidade do salário — undSalFixo" req>
                  <Sel value={d25.undSalFixo} onChange={v => u("undSalFixo", v)}>
                    <SelectItem value="1">1 — Por hora</SelectItem>
                    <SelectItem value="2">2 — Por dia</SelectItem>
                    <SelectItem value="3">3 — Por semana</SelectItem>
                    <SelectItem value="4">4 — Por quinzena</SelectItem>
                    <SelectItem value="5">5 — Por mês (padrão)</SelectItem>
                    <SelectItem value="6">6 — Por tarefa</SelectItem>
                    <SelectItem value="7">7 — Variável</SelectItem>
                  </Sel>
                </Campo>
              </>
            )}
          </>
        )}
        <Campo label="Reconhec. de motivo de desligamento diferente?">
          <Sel value={d25.reconhMtvDeslig} onChange={v => u("reconhMtvDeslig", v)}>
            <SelectItem value="N">N — Não</SelectItem>
            <SelectItem value="S">S — Sim</SelectItem>
          </Sel>
        </Campo>
      </Secao>

      <Secao n="4.3" title="Consolidação dos Valores do Contrato (infoCons)">
        <Campo label="Início do Processo (AAAA-MM)" req>
          <Input type="month" value={d25.iniProc} onChange={e => u("iniProc", e.target.value)} className="h-9 text-sm" />
        </Campo>
        <Campo label="Fim do Processo (AAAA-MM)" req>
          <Input type="month" value={d25.fimProc} onChange={e => u("fimProc", e.target.value)} className="h-9 text-sm" />
        </Campo>
        <Campo label="Repercussão do Processo Trabalhista *" req full>
          <Sel value={d25.repercussao} onChange={v => u("repercussao", v)}>
            <SelectItem value="1">1 - Decisão com repercussão tributária e/ou FGTS com rendimentos informados em S-2501</SelectItem>
            <SelectItem value="2">2 - Decisão sem repercussão tributária ou FGTS</SelectItem>
            <SelectItem value="3">3 - Decisão com repercussão exclusiva para declaração de rendimentos para fins de Imposto de Renda com rendimentos informados em S-2501</SelectItem>
            <SelectItem value="4">4 - Decisão com repercussão exclusiva para declaração de rendimentos para fins de Imposto de Renda com pagamento através de depósito judicial</SelectItem>
            <SelectItem value="5">5 - Decisão com repercussão tributária e/ou FGTS com pagamento através de depósito judicial</SelectItem>
          </Sel>
        </Campo>

        {/* Indicador S-2501 */}
        {d25.repercussao === "1" || d25.repercussao === "3" ? (
          <div className="sm:col-span-2 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-700 px-4 py-3">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">S-2501 obrigatório para esta repercussão</p>
              <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
                A opção {d25.repercussao} exige que os rendimentos sejam informados no S-2501. Após salvar o S-2500, você será direcionado para escriturar o S-2501.
              </p>
            </div>
          </div>
        ) : d25.repercussao === "2" ? (
          <div className="sm:col-span-2 flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 dark:bg-blue-950/20 dark:border-blue-800 px-4 py-3">
            <Info className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
            <p className="text-sm text-blue-700 dark:text-blue-300">
              <strong>S-2501 não é gerado.</strong> Decisão sem repercussão tributária ou FGTS — não há bases de cálculo a informar.
            </p>
          </div>
        ) : (d25.repercussao === "4" || d25.repercussao === "5") ? (
          <div className="sm:col-span-2 flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 dark:bg-blue-950/20 dark:border-blue-800 px-4 py-3">
            <Info className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
            <p className="text-sm text-blue-700 dark:text-blue-300">
              <strong>S-2501 não é gerado.</strong> Pagamento realizado através de depósito judicial — não requer S-2501.
            </p>
          </div>
        ) : null}

        <div className="sm:col-span-2 flex flex-wrap gap-3">
          <Toggle checked={d25.indIndenSD} onChange={v => u("indIndenSD", v)} label="Indenização substitutiva do seguro-desemprego" />
          <Toggle checked={d25.indIndenAbono} onChange={v => u("indIndenAbono", v)} label="Indenização substitutiva de abono salarial" />
        </div>
        <div className="sm:col-span-2 flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={downloadPlanilhaRepercussoes} className="gap-1.5 text-xs">
            <Download className="h-3.5 w-3.5" />
            Baixar planilha de referência (repercussões + bases)
          </Button>
        </div>
      </Secao>

      {/* ── Bases de Cálculo — tabela única ─────────────────────────────── */}
      <Secao n="4" title="Bases de Cálculo por Competência">
        <div className="sm:col-span-2 space-y-3">
          {/* Import bar */}
          <div className="flex items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-2.5">
            <p className="text-xs text-muted-foreground">
              Importe uma planilha com as colunas abaixo ou adicione linhas manualmente.
              <span className="ml-1 font-mono text-[10px] bg-muted/70 rounded px-1.5 py-0.5 whitespace-nowrap">
                Competência · Base CP Mensal · Base CP 13º · Grau Exposição · Base FGTS
              </span>
            </p>
            <input
              ref={basesFileRef}
              type="file"
              accept=".csv,.xlsx,.xls,.txt"
              className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleBasesImport(f); e.target.value = ""; }}
            />
            <Button
              type="button"
              variant="default"
              size="sm"
              className="shrink-0 gap-1.5 whitespace-nowrap"
              onClick={() => basesFileRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" />
              Importar Planilha
            </Button>
          </div>

          {/* Table */}
          <PerTable
            title="Competências"
            cols={[
              { key: "perRef",        label: "Competência (AAAA-MM)",     placeholder: "2023-01" },
              { key: "vrBcCP",        label: "Base CP Remuneração (R$)",  placeholder: "0.00" },
              { key: "vrBcCPDec",     label: "Base CP 13º Salário (R$)",  placeholder: "0.00" },
              { key: "grauExposicao", label: "Grau Exposição",            placeholder: "1/2/3" },
              { key: "vrBcFGTS",      label: "Base FGTS (R$)",            placeholder: "0.00" },
            ]}
            rows={d25.bcBases}
            onChange={rows => u("bcBases", rows)}
          />
        </div>
      </Secao>
    </div>
  );
}

// ─── S-2501 Escrituração ──────────────────────────────────────────────────────
function EscrituracaoS2501({ d25o1, set25o1 }: { d25o1: D25o1; set25o1: React.Dispatch<React.SetStateAction<D25o1>> }) {
  const u = <K extends keyof D25o1>(k: K, v: D25o1[K]) => set25o1(p => ({ ...p, [k]: v }));
  const { toast } = useToast();
  const tribFileRef = useRef<HTMLInputElement>(null);

  const norm = (s: string) =>
    String(s).trim().toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");

  function handleTributacoesImport(file: File) {
    function processData(rawData: string[][]) {
      const rawHeader = rawData[0] ?? [];
      const header = rawHeader.map(norm);

      const col = (...keys: string[]) => {
        const nkeys = keys.map(norm);
        for (const nk of nkeys) { const idx = header.indexOf(nk); if (idx >= 0) return idx; }
        for (const nk of nkeys) { if (!nk) continue; const idx = header.findIndex(h => h.startsWith(nk)); if (idx >= 0) return idx; }
        for (const nk of nkeys) { if (nk.length < 6) continue; const idx = header.findIndex(h => h.includes(nk)); if (idx >= 0) return idx; }
        return -1;
      };

      const iPerRef     = col("Mês pagamento", "Mes pagamento", "mespagamento", "mes", "periodo", "competencia");
      const iVrBcCP     = col(
        "Valor Base Calculo Contribuição Previdenciaria sobre Remuneração",
        "Base de calculo da contribuicao previdenciaria mensal",
        "Base de calculo mensal",
        "Valor Base Calculo", "valorbcalculo", "basecalculo", "vrBcCP", "basemensal",
      );
      const iVrBcCPDec  = col(
        "Base de calculo da contribuicao previdenciaria de 13 salario",
        "Base de calculo do 13 salario",
        "Base calculo 13 salario",
        "Base 13 salario",
        "Valor Base Calculo 13",
        "vrBcCPDec", "bcCPDec", "base13", "bc13dec",
      );
      const iCodReceita = col("Código de receita", "Codigo de receita", "codreceita", "codigoreceita", "codigo");
      const iValor      = col("Valor", "valor", "vrcontribuicao");

      if (iPerRef < 0) {
        toast({ title: "Coluna de mês/período não encontrada na planilha", variant: "destructive" });
        return;
      }

      const g = (row: string[], idx: number) => idx >= 0 ? String(row[idx] ?? "").trim() : "";
      const toYYYYMM = (d: string) => {
        const m = d.match(/^(\d{2})[\/\-](\d{4})$/);
        return m ? `${m[2]}-${m[1]}` : d;
      };

      const newTribs: TribRow[] = [];
      for (const row of rawData.slice(1)) {
        if (!row.some(v => String(v).trim())) continue;
        const raw = g(row, iPerRef);
        if (!raw) continue;
        newTribs.push({
          perRef:     toYYYYMM(raw),
          vrBcCP:     g(row, iVrBcCP),
          vrBcCPDec:  g(row, iVrBcCPDec),
          codReceita: g(row, iCodReceita),
          valor:      g(row, iValor),
        });
      }

      if (newTribs.length === 0) {
        toast({ title: "Nenhum lançamento encontrado na planilha", variant: "destructive" });
        return;
      }
      u("tributacoes", newTribs);
      toast({ title: `${newTribs.length} lançamento(s) importado(s) com sucesso` });
    }

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext === "csv" || ext === "txt") {
      Papa.parse<string[]>(file, { skipEmptyLines: true, complete: res => processData(res.data as string[][]) });
    } else {
      const reader = new FileReader();
      reader.onload = e => {
        const wb = XLSX.read(new Uint8Array(e.target!.result as ArrayBuffer), { type: "array" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        processData(XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: "" }) as string[][]);
      };
      reader.readAsArrayBuffer(file);
    }
  }

  const parseFlt2 = (s: string) => parseFloat(String(s).replace(",", ".")) || 0;
  const tribList: TribRow[] = d25o1.tributacoes ?? [];
  const mesesOrdenados = [...new Set(tribList.map(r => r.perRef))].sort();
  const porMes = mesesOrdenados.map(mes => {
    const linhas = tribList.filter(r => r.perRef === mes);
    return {
      mes,
      linhas,
      baseMensal: parseFlt2(linhas[0]?.vrBcCP ?? "0"),
      base13: parseFlt2(linhas[0]?.vrBcCPDec ?? "0"),
      subtotal: linhas.reduce((s, r) => s + parseFlt2(r.valor), 0),
    };
  });
  const totalGeral = tribList.reduce((s, r) => s + parseFlt2(r.valor), 0);
  const fmtBRL = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="space-y-4">
      <Secao n="1" title="Identificação do Evento">
        <Campo label="Indicativo de Retificação" req>
          <Sel value={d25o1.indRetif} onChange={v => u("indRetif", v)}>
            <SelectItem value="1">1 — Original</SelectItem>
            <SelectItem value="2">2 — Retificação</SelectItem>
          </Sel>
        </Campo>
        {d25o1.indRetif === "2" && (
          <Campo label="Número do Recibo a Retificar" req>
            <Input value={d25o1.nrRec} onChange={e => u("nrRec", e.target.value)} placeholder="Ex: 1.3.000100000000000" className="h-9 text-sm" />
          </Campo>
        )}
        <Campo label="Processo de Emissão">
          <Sel value={d25o1.procEmi} onChange={v => u("procEmi", v)}>
            <SelectItem value="1">1 — Aplicativo do empregador</SelectItem>
            <SelectItem value="2">2 — Aplicativo governamental</SelectItem>
          </Sel>
        </Campo>
        <Campo label="Versão do Processo">
          <Input value={d25o1.verProc} onChange={e => u("verProc", e.target.value)} className="h-9 text-sm" />
        </Campo>
      </Secao>

      <Secao n="2" title="Identificação do Empregador">
        <Campo label="Tipo de Inscrição" req>
          <Sel value={d25o1.tpInsc} onChange={v => u("tpInsc", v)}>
            <SelectItem value="1">1 — CNPJ</SelectItem>
            <SelectItem value="2">2 — CPF</SelectItem>
          </Sel>
        </Campo>
        <Campo label="Número de Inscrição (CNPJ/CPF)" req>
          <Input value={d25o1.nrInsc} onChange={e => u("nrInsc", e.target.value)} placeholder="00.000.000/0000-00" className="h-9 text-sm" />
        </Campo>
      </Secao>

      <Secao n="3" title="Identificação do Processo">
        <Campo label="Número do Processo" req>
          <Input value={d25o1.nrProc} onChange={e => u("nrProc", e.target.value)} placeholder="Ex: 0001234-12.2023.5.01.0001" className="h-9 text-sm" />
        </Campo>
        <Campo label="Observação" full>
          <Input value={d25o1.obsProc} onChange={e => u("obsProc", e.target.value)} placeholder="Observação referente ao processo (opcional)" className="h-9 text-sm" />
        </Campo>
      </Secao>

      <Secao n="4.1" title="Informações de CP — Identificação do Trabalhador">
        <Campo label="CPF do Trabalhador" req>
          <Input value={d25o1.cpfTrab} onChange={e => u("cpfTrab", e.target.value)} placeholder="000.000.000-00" className="h-9 text-sm" />
        </Campo>
        <Campo label="Nome do Trabalhador" req>
          <Input value={d25o1.nmTrab} onChange={e => u("nmTrab", e.target.value)} className="h-9 text-sm" />
        </Campo>
      </Secao>

      <Secao n="4.2" title="Informações de CP — Referência de Pagamento (infoPgtoTotGeral)">
        <Campo label="Mês/Ano de Pagamento (AAAA-MM)" req>
          <Input type="month" value={d25o1.dtPgto} onChange={e => u("dtPgto", e.target.value)} className="h-9 text-sm" />
        </Campo>
      </Secao>

      <Secao n="4.3" title="Informações de CP — Imposto de Renda (infoIR)">
        <div className="sm:col-span-2">
          <Toggle checked={d25o1.temIR} onChange={v => u("temIR", v)} label="Há incidência de IRRF?" />
        </div>
        {d25o1.temIR && (
          <>
            <Campo label="Tipo de IR" req>
              <Sel value={d25o1.tpIR} onChange={v => u("tpIR", v)}>
                <SelectItem value="1">1 — RRA – Rendimentos de Anos-Calendário Anteriores</SelectItem>
                <SelectItem value="2">2 — Tributação na competência (normal)</SelectItem>
                <SelectItem value="3">3 — Tributação exclusiva na fonte</SelectItem>
                <SelectItem value="4">4 — Rendimento isento de IR</SelectItem>
              </Sel>
            </Campo>
            <Campo label="Base de Cálculo do IR (R$)">
              <Input value={d25o1.baseIR} onChange={e => u("baseIR", e.target.value)} placeholder="0,00" className="h-9 text-sm" />
            </Campo>
            <Campo label="Imposto Devido (R$)">
              <Input value={d25o1.impDevido} onChange={e => u("impDevido", e.target.value)} placeholder="0,00" className="h-9 text-sm" />
            </Campo>
          </>
        )}
      </Secao>

      <Secao n="4.4" title="Informações de CP — Contribuição do Segurado (infoCPSeg)">
        <div className="sm:col-span-2">
          <Toggle checked={d25o1.temCP} onChange={v => u("temCP", v)} label="Há contribuição previdenciária do segurado?" />
        </div>
        {d25o1.temCP && (
          <>
            <PerTable
              title="Contribuição mensal por período (infoCPMensal)"
              cols={[
                { key: "perRef",   label: "Período (AAAA-MM)", placeholder: "2023-01" },
                { key: "vrBcCP",   label: "Vr. Bc. CP (R$)",   placeholder: "0.00" },
                { key: "vrCPSeg",  label: "Vr. CP Segurado",   placeholder: "0.00" },
                { key: "vrCPEmp",  label: "Vr. CP Empresa",    placeholder: "0.00" },
                { key: "vrCPSat",  label: "Vr. CP SAT",        placeholder: "0.00" },
              ]}
              rows={d25o1.cpMensal}
              onChange={rows => u("cpMensal", rows)}
            />
            <PerTable
              title="Contribuição 13º Salário por período (infoCPDec)"
              cols={[
                { key: "perRef",   label: "Período (AAAA-MM)", placeholder: "2023-01" },
                { key: "vrBcCP",   label: "Vr. Bc. CP 13º (R$)", placeholder: "0.00" },
                { key: "vrCPSeg",  label: "Vr. CP Seg. 13º",  placeholder: "0.00" },
                { key: "vrCPEmp",  label: "Vr. CP Emp. 13º",  placeholder: "0.00" },
                { key: "vrCPSat",  label: "Vr. CP SAT 13º",   placeholder: "0.00" },
              ]}
              rows={d25o1.cpDec}
              onChange={rows => u("cpDec", rows)}
            />
          </>
        )}
      </Secao>

      <Secao n="4.5" title="Informações de CP — FGTS (infoFGTS)">
        <div className="sm:col-span-2">
          <Toggle checked={d25o1.temFGTS} onChange={v => u("temFGTS", v)} label="Há FGTS nesta competência?" />
        </div>
        {d25o1.temFGTS && (
          <>
            <Campo label="Data do Arq. Base (AAAA-MM)" req>
              <Input value={d25o1.dtArqBase} onChange={e => u("dtArqBase", e.target.value)} placeholder="2023-01" className="h-9 text-sm" />
            </Campo>
            <Campo label="Percentual do FGTS (%)">
              <Sel value={d25o1.percFGTS} onChange={v => u("percFGTS", v)}>
                <SelectItem value="8">8% — Geral</SelectItem>
                <SelectItem value="2">2% — Aprendiz</SelectItem>
              </Sel>
            </Campo>
            <Campo label="Vr. Bc. FGTS (R$)">
              <Input value={d25o1.vrBcFGTS} onChange={e => u("vrBcFGTS", e.target.value)} placeholder="0,00" className="h-9 text-sm" />
            </Campo>
            <Campo label="Vr. FGTS (R$)">
              <Input value={d25o1.vrFGTS} onChange={e => u("vrFGTS", e.target.value)} placeholder="0,00" className="h-9 text-sm" />
            </Campo>
          </>
        )}
      </Secao>

      <Secao n="4.6" title="Tributações por Código de Receita">
        <div className="sm:col-span-2 space-y-3">
          {/* Import bar */}
          <div className="flex items-center justify-between gap-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-2.5">
            <p className="text-xs text-muted-foreground">
              Importe a planilha S-2501. Múltiplas linhas por competência (um código de receita por linha).
              <span className="ml-1 font-mono text-[10px] bg-muted/70 rounded px-1.5 py-0.5 whitespace-nowrap">
                Mês pagamento · Base Mensal · Base 13º · Cód. Receita · Valor
              </span>
            </p>
            <input
              ref={tribFileRef}
              type="file"
              accept=".csv,.xlsx,.xls,.txt"
              className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleTributacoesImport(f); e.target.value = ""; }}
            />
            <Button
              type="button"
              variant="default"
              size="sm"
              className="shrink-0 gap-1.5 whitespace-nowrap"
              onClick={() => tribFileRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" />
              Importar Planilha
            </Button>
          </div>

          {/* Editable table */}
          <PerTable
            title="Lançamentos por Período / Código de Receita"
            cols={[
              { key: "perRef",     label: "Período (AAAA-MM)",    placeholder: "2024-01" },
              { key: "codReceita", label: "Cód. Receita",          placeholder: "108251"  },
              { key: "vrBcCP",     label: "Base Mensal (R$)",      placeholder: "0,00"    },
              { key: "vrBcCPDec",  label: "Base 13º Sal. (R$)",   placeholder: "0,00"    },
              { key: "valor",      label: "Valor (R$)",            placeholder: "0,00"    },
            ]}
            rows={tribList}
            onChange={rows => u("tributacoes", rows)}
          />
        </div>
      </Secao>

      {/* Resumo agrupado por mês */}
      {porMes.length > 0 && (
        <Secao n="Resumo" title="Resumo de Tributações por Competência">
          <div className="sm:col-span-2 space-y-2">
            <div className="rounded-md border border-border overflow-hidden text-xs">
              <table className="w-full">
                <thead>
                  <tr className="bg-muted/40 border-b border-border">
                    <th className="px-3 py-2 text-left font-medium text-muted-foreground w-24">Competência</th>
                    <th className="px-3 py-2 text-left font-medium text-muted-foreground">Cód. Receita</th>
                    <th className="px-3 py-2 text-right font-medium text-muted-foreground">Base Mensal</th>
                    <th className="px-3 py-2 text-right font-medium text-muted-foreground">Base 13º Sal.</th>
                    <th className="px-3 py-2 text-right font-medium text-muted-foreground">Valor (R$)</th>
                  </tr>
                </thead>
                <tbody>
                  {porMes.map(({ mes, linhas, baseMensal, base13, subtotal }) => (
                    <React.Fragment key={mes}>
                      {/* Month header — shows bases for the period */}
                      <tr className="bg-primary/5 border-t border-border/60">
                        <td className="px-3 py-1.5 font-semibold text-primary">{mes}</td>
                        <td className="px-3 py-1.5 text-muted-foreground text-[10px]">{linhas.length} cód(s)</td>
                        <td className="px-3 py-1.5 text-right font-medium text-foreground">
                          {baseMensal > 0 ? `R$ ${fmtBRL(baseMensal)}` : <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className={cn("px-3 py-1.5 text-right font-medium", base13 > 0 ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>
                          {base13 > 0 ? `R$ ${fmtBRL(base13)}` : "—"}
                        </td>
                        <td className="px-3 py-1.5 text-right font-semibold text-primary">
                          R$ {fmtBRL(subtotal)}
                        </td>
                      </tr>
                      {/* Contribution rows per código de receita */}
                      {linhas.map((r, i) => (
                        <tr key={`${mes}-${i}`} className="border-t border-border/20 hover:bg-muted/10">
                          <td className="px-3 py-1 text-muted-foreground" />
                          <td className="px-3 py-1 font-mono text-[11px] text-muted-foreground">{r.codReceita || "—"}</td>
                          <td className="px-3 py-1 text-right text-muted-foreground">{r.vrBcCP || "—"}</td>
                          <td className={cn("px-3 py-1 text-right", r.vrBcCPDec && parseFlt2(r.vrBcCPDec) > 0 ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground/50")}>
                            {r.vrBcCPDec && parseFlt2(r.vrBcCPDec) > 0 ? r.vrBcCPDec : "—"}
                          </td>
                          <td className="px-3 py-1 text-right">{r.valor}</td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-border bg-muted/30 font-semibold">
                    <td colSpan={4} className="px-3 py-2.5 text-right text-muted-foreground">
                      Total Geral — {mesesOrdenados.length} competência(s) · {tribList.length} lançamento(s)
                    </td>
                    <td className="px-3 py-2.5 text-right text-primary text-sm">R$ {fmtBRL(totalGeral)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </Secao>
      )}
    </div>
  );
}

// ─── Retification seed helpers ────────────────────────────────────────────────
const _arr = (x: unknown) => (Array.isArray(x) ? x as Array<Record<string, unknown>> : []);
const _str = (v: unknown, fb = "") => (v != null ? String(v) : fb);

// Reconstrói o estado D25 a partir dos dados armazenados em extraData.s2500.
function seedToD25(s: Record<string, unknown>, nrRec: string): D25 {
  const arr = _arr;
  const str = _str;

  // Reconstrói bcBases a partir dos arrays de FGTS e CP
  const byPerRef = new Map<string, BcBase>();
  const ensure = (perRef: string) => {
    if (!byPerRef.has(perRef))
      byPerRef.set(perRef, { perRef, vrBcCP: "", vrBcCPDec: "", grauExposicao: "", vrBcFGTS: "" });
    return byPerRef.get(perRef)!;
  };
  arr(s.infoBCFGTS).forEach(r => { ensure(str(r.perRef)).vrBcFGTS = str(r.vrBcFGTS); });
  arr(s.infoCPCalc).forEach(r => { ensure(str(r.perRef)).vrBcCP = str(r.vrBcCP); });
  arr(s.infoCPCalcDec).forEach(r => { ensure(str(r.perRef)).vrBcCPDec = str(r.vrBcCP); });
  const ag = s.infoAgNocivo as Record<string, unknown> | undefined;
  if (ag?.grauExposicao) {
    const first = byPerRef.values().next().value;
    if (first) first.grauExposicao = str(ag.grauExposicao);
  }

  return {
    ...D25_DEF,
    indRetif: "2",
    nrRec,
    procEmi: str(s.procEmi, D25_DEF.procEmi),
    verProc: str(s.verProc, D25_DEF.verProc),
    tpInsc: str(s.tpInscEmpregador, D25_DEF.tpInsc),
    nrInsc: str(s.nrInsc),
    nrProc: str(s.nrProc),
    origem: str(s.origem, D25_DEF.origem),
    obsProc: str(s.obsProc),
    dtSent: str(s.dtSent),
    ufVara: str(s.ufVara),
    codMunic: str(s.codMunic),
    idVara: str(s.idVara),
    cpfTrab: str(s.cpfTrab),
    nmTrab: str(s.nmTrab),
    dtNascto: str(s.dtNascto),
    nis: str(s.nis),
    matricula: str(s.matricula),
    tpContr: str(s.tpContr, D25_DEF.tpContr),
    dtAdm: str(s.dtAdmOrig),
    dtDeslig: str(s.dtDeslig),
    mtvDeslig: str(s.mtvDeslig, D25_DEF.mtvDeslig),
    indAvPrev: str(s.indAvPrev, D25_DEF.indAvPrev),
    reconhVinculo: str(s.reconhecimentoVinculo, D25_DEF.reconhVinculo),
    reintegrado: str(s.reintegrado, D25_DEF.reintegrado),
    reconhCateg: str(s.reconhCateg, D25_DEF.reconhCateg),
    reconhNatAtiv: str(s.reconhNatAtiv, D25_DEF.reconhNatAtiv),
    reconhMtvDeslig: str(s.reconhMtvDeslig, D25_DEF.reconhMtvDeslig),
    tpRegTrab: str(s.tpRegTrab, D25_DEF.tpRegTrab),
    tpRegPrev: str(s.tpRegPrev, D25_DEF.tpRegPrev),
    codCateg: str(s.codCateg),
    iniProc: str(s.iniProc),
    fimProc: str(s.fimProc),
    repercussao: str(s.repercussao, D25_DEF.repercussao),
    indIndenSD: s.indIndenSD === "S" || s.indIndenSD === true,
    indIndenAbono: s.indIndenAbono === "S" || s.indIndenAbono === true,
    bcBases: Array.from(byPerRef.values()),
  };
}

// Reconstrói o estado D25o1 a partir dos dados armazenados em extraData.s2501.
function seedToD25o1(s: Record<string, unknown>, nrRec: string): D25o1 {
  const arr = _arr;
  const str = _str;

  const cpMensal = arr(s.infoCPMensal).map(r => ({
    perRef: str(r.perRef),
    vrBcCP: str(r.vrBcCP ?? r.brBasCP),
    vrCPSeg: str(r.vrCPSeg ?? r.vlrCPSeg),
    vrCPEmp: str(r.vrCPEmp ?? r.vlrCPEmp),
    vrCPSat: str(r.vrCPSat ?? r.vlrCPSat),
  }));
  const cpDec = arr(s.infoCPDec).map(r => ({
    perRef: str(r.perRef),
    vrBcCP: str(r.vrBcCP ?? r.brBasCP),
    vrCPSeg: str(r.vrCPSeg ?? r.vlrCPSeg),
    vrCPEmp: str(r.vrCPEmp ?? r.vlrCPEmp),
    vrCPSat: str(r.vrCPSat ?? r.vlrCPSat),
  }));

  return {
    ...D25O1_DEF,
    indRetif: "2",
    nrRec,
    procEmi: str(s.procEmi, D25O1_DEF.procEmi),
    verProc: str(s.verProc, D25O1_DEF.verProc),
    tpInsc: str(s.tpInscEmpregador, D25O1_DEF.tpInsc),
    nrInsc: str(s.nrInsc),
    nrProc: str(s.nrProc),
    obsProc: str(s.obsProc),
    cpfTrab: str(s.cpfTrab),
    nmTrab: str(s.nmTrab),
    dtPgto: str(s.dtPgto),
    temIR: !!(s.tpIR),
    tpIR: str(s.tpIR, D25O1_DEF.tpIR),
    baseIR: s.baseIR != null ? str(s.baseIR) : "",
    impDevido: s.impDevido != null ? str(s.impDevido) : "",
    temCP: cpMensal.length > 0 || cpDec.length > 0,
    cpMensal,
    cpDec,
    temFGTS: s.temFGTS === true || s.vrBcFGTS != null,
    dtArqBase: str(s.dtArqBase),
    percFGTS: str(s.percFGTS, D25O1_DEF.percFGTS),
    vrBcFGTS: s.vrBcFGTS != null ? str(s.vrBcFGTS) : "",
    vrFGTS: s.vrFGTS != null ? str(s.vrFGTS) : "",
    tributacoes: (Array.isArray(s.tributacoes) ? s.tributacoes : []) as TribRow[],
  };
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function NovaTransmissao() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const { toast } = useToast();
  const qc = useQueryClient();

  const formIdFromUrl = (() => {
    const p = new URLSearchParams(search);
    const v = p.get("formId"); return v ? Number(v) : null;
  })();
  const eventTypeFromUrl = new URLSearchParams(search).get("eventType") ?? "S2500";

  const [step, setStep] = useState(0);
  const [successState, setSuccessState] = useState<{ txId: number; wasS2500: boolean; repercussao?: string } | null>(null);
  const [productionConfirmOpen, setProductionConfirmOpen] = useState(false);

  // Step 0
  const [ambiente, setAmbiente] = useState("homologacao");
  const [eventType, setEventType] = useState(eventTypeFromUrl === "S2501" ? "S2501" : "S2500");
  const [cnpj, setCnpj] = useState("");

  // Step 1
  const [cpfSearch, setCpfSearch] = useState("");
  const [selectedFormId, setSelectedFormId] = useState<number | null>(formIdFromUrl);

  const { data: allForms } = useListProcessForms({}, { query: { queryKey: getListProcessFormsQueryKey() } });
  const selectedForm = selectedFormId ? (allForms ?? []).find(f => f.id === selectedFormId) ?? null : null;
  const formsByCpf = cpfSearch.replace(/\D/g, "").length >= 3
    ? (allForms ?? []).filter(f => f.cpfReclamante.replace(/\D/g, "").includes(cpfSearch.replace(/\D/g, "")))
    : [];

  // Step 2
  const [d25,   set25]   = useState<D25>(D25_DEF);
  const [d25o1, set25o1] = useState<D25o1>(D25O1_DEF);

  // Step 3
  const [certificateId, setCertificateId] = useState<number | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const { data: certs } = useListCertificates({ query: { queryKey: getListCertificatesQueryKey() } });

  // Pre-fill from URL form
  useEffect(() => {
    if (!formIdFromUrl || !allForms) return;
    const f = allForms.find(x => x.id === formIdFromUrl);
    if (f) selectForm(f.id);
  }, [formIdFromUrl, allForms]);

  // Pre-fill escrituração from selected form
  useEffect(() => {
    if (!selectedForm) return;
    // Prefer cnpjCliente, fall back to cnpjReclamada, then whatever was already in the field
    const formCnpj = selectedForm.cnpjCliente || selectedForm.cnpjReclamada || "";
    const resolvedCnpj = cnpj || formCnpj;
    set25(p => ({
      ...p,
      nrInsc: resolvedCnpj || p.nrInsc,
      nrProc: selectedForm.numeroProcesso ?? p.nrProc,
      origem: mapOrigem(selectedForm.origemProcesso),
      obsProc: selectedForm.observacoes ?? "",
      cpfTrab: selectedForm.cpfReclamante,
      nmTrab: selectedForm.nomeReclamante,
      dtNascto: selectedForm.dataNascimento ?? "",
      nis: selectedForm.nisPis ?? "",
      matricula: selectedForm.matricula ?? "",
      tpContr: mapTpContr(selectedForm.tipoContrato),
      dtAdm: selectedForm.dataAdmissao ?? "",
      // Legacy: data was stored in motivoDesligamento as "data:DD/MM/AAAA"
      dtDeslig: (() => {
        if (selectedForm.dataDesligamento && !["Informada","Sem desligamento"].includes(selectedForm.dataDesligamento))
          return selectedForm.dataDesligamento;
        if (selectedForm.motivoDesligamento?.startsWith("data:"))
          return selectedForm.motivoDesligamento.replace("data:", "");
        return "";
      })(),
      mtvDeslig: mapMtvDeslig(
        selectedForm.motivoDesligamento?.startsWith("data:")
          ? ""
          : selectedForm.motivoDesligamento
      ),
      indAvPrev: mapAvPrev(selectedForm.avisoPrevio),
      reconhVinculo: selectedForm.reconhecimentoVinculo === "Sim" ? "S" : "N",
      // infoCons period from form questionnaire
      iniProc: selectedForm.competenciaInicial ?? "",
      fimProc: selectedForm.competenciaFinal ?? "",
      // infoProcJud (dados da vara judicial)
      dtSent: selectedForm.dataSentencaHomologacao ?? p.dtSent,
      ufVara: selectedForm.uf ?? p.ufVara,
      codMunic: selectedForm.codMunicipio ?? p.codMunic,
      idVara: selectedForm.vara ?? p.idVara,
      // infoCCP (dados CCP/NINTER quando origem=2)
      dtCCP: selectedForm.dataConciliacao ?? p.dtCCP,
      // remuneracao base (obrigatório para CLT)
      vrSalFx: selectedForm.remuneracaoBase ? String(selectedForm.remuneracaoBase) : p.vrSalFx,
      tpRegTrab: mapTpRegTrab(selectedForm.regimeTrabalhista),
      tpRegPrev: mapTpRegPrev(selectedForm.regimePrevidenciario),
      // Bases de cálculo por competência preenchidas no formulário do cliente (Etapa 5)
      bcBases: p.bcBases.length > 0 ? p.bcBases : parseCompetenciaValoresToBcBases(selectedForm.competenciaValores),
    }));
    set25o1(p => ({
      ...p,
      nrInsc: resolvedCnpj || p.nrInsc,
      nrProc: selectedForm.numeroProcesso ?? p.nrProc,
      obsProc: selectedForm.observacoes ?? "",
      cpfTrab: selectedForm.cpfReclamante,
      nmTrab: selectedForm.nomeReclamante,
      tpIR: selectedForm.irTipo ?? "1",
      baseIR: selectedForm.irBase ?? "",
      impDevido: selectedForm.irImpDevido ?? "",
    }));
    if (formCnpj && !cnpj) setCnpj(formCnpj);
  }, [selectedForm?.id]);

  // When CNPJ changes, update nrInsc in both
  useEffect(() => {
    if (!cnpj) return;
    set25(p => ({ ...p, nrInsc: cnpj }));
    set25o1(p => ({ ...p, nrInsc: cnpj }));
  }, [cnpj]);

  function selectForm(id: number) {
    const f = (allForms ?? []).find(x => x.id === id);
    if (!f) return;
    setSelectedFormId(id);
    if (f.cnpjCliente && !cnpj) setCnpj(f.cnpjCliente);
  }

  const createTransmission = useCreateTransmission({
    mutation: {
      onSuccess: tx => {
        setValidationError(null);
        qc.invalidateQueries({ queryKey: getListTransmissionsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        qc.invalidateQueries({ queryKey: getGetRecentTransmissionsQueryKey() });
        qc.invalidateQueries({ queryKey: getListProcessFormsQueryKey() });
        setSuccessState({ txId: tx.id, wasS2500: eventType === "S2500", repercussao: eventType === "S2500" ? d25.repercussao : undefined });
      },
      onError: (err: unknown) => {
        // Extract the full validation message from the 422 response body.
        // For other errors fall back to the Error message.
        const apiData = (err as { data?: { error?: string } })?.data;
        if (apiData?.error) {
          setValidationError(apiData.error);
        } else {
          setValidationError(null);
          toast({ title: err instanceof Error ? err.message : "Erro ao criar transmissão", variant: "destructive" });
        }
      },
    },
  });

  function parseFlt(v: string): number { return parseFloat((v || "0").replace(",", ".")) || 0; }

  function handleSubmit(productionConfirmed = false) {
    if (!certificateId) { toast({ title: "Selecione um certificado", variant: "destructive" }); return; }
    if (ambiente === "producao" && !productionConfirmed) {
      setProductionConfirmOpen(true);
      return;
    }

    const s2500Payload = eventType === "S2500" ? {
      indRetif: d25.indRetif, nrRec: d25.nrRec, procEmi: d25.procEmi, verProc: d25.verProc,
      nrProc: d25.nrProc, origem: d25.origem,
      cpfTrab: d25.cpfTrab, nmTrab: d25.nmTrab, dtNascto: d25.dtNascto, nis: d25.nis,
      matricula: d25.matricula, tpContr: d25.tpContr, dtAdmOrig: d25.dtAdm, dtDeslig: d25.dtDeslig,
      mtvDeslig: d25.mtvDeslig, indAvPrev: d25.indAvPrev, reconhecimentoVinculo: d25.reconhVinculo,
      obsProc: d25.obsProc || undefined,
      reintegrado: d25.reintegrado,
      reconhCateg: d25.reconhCateg,
      reconhNatAtiv: d25.reconhNatAtiv,
      reconhMtvDeslig: d25.reconhMtvDeslig,
      iniProc: d25.iniProc || undefined,
      fimProc: d25.fimProc || undefined,
      repercussao: d25.repercussao || undefined,
      indIndenSD: d25.indIndenSD ? "S" : "N",
      indIndenAbono: d25.indIndenAbono ? "S" : "N",
      dtSent: d25.dtSent || undefined,
      ufVara: d25.ufVara || undefined,
      codMunic: d25.codMunic || undefined,
      idVara: d25.idVara || undefined,
      // infoCCP (origem=2)
      dtCCP: d25.dtCCP || undefined,
      tpCCP: d25.tpCCP || undefined,
      cnpjCCP: d25.cnpjCCP || undefined,
      // remuneracao (obrigatório para CLT)
      vrSalFx: d25.vrSalFx ? parseFlt(d25.vrSalFx) : undefined,
      undSalFixo: d25.undSalFixo || undefined,
      tpRegTrab: d25.tpRegTrab || undefined,
      tpRegPrev: d25.tpRegPrev || undefined,
      codCateg: d25.codCateg || undefined,
      tpInscEmpregador: d25.tpInsc || undefined,
      infoBCFGTS: d25.bcBases
        .filter(r => parseFlt(r.vrBcFGTS) > 0)
        .map(r => ({ perRef: r.perRef, vrBcFGTS: parseFlt(r.vrBcFGTS) })),
      infoBCFGTSDec: [],
      infoCPCalc: d25.bcBases
        .filter(r => parseFlt(r.vrBcCP) > 0)
        .map(r => ({ perRef: r.perRef, vrBcCP: parseFlt(r.vrBcCP) })),
      infoCPCalcDec: d25.bcBases
        .filter(r => parseFlt(r.vrBcCPDec) > 0)
        .map(r => ({ perRef: r.perRef, vrBcCP: parseFlt(r.vrBcCPDec) })),
      infoAgNocivo: (() => {
        const r = d25.bcBases.find(b => b.grauExposicao && ["1","2","3"].includes(b.grauExposicao.trim()));
        return r ? { grauExposicao: r.grauExposicao.trim() } : undefined;
      })(),
    } : undefined;

    const s2501Payload = eventType === "S2501" ? {
      indRetif: d25o1.indRetif, nrRec: d25o1.nrRec, procEmi: d25o1.procEmi, verProc: d25o1.verProc,
      nrProc: d25o1.nrProc,
      obsProc: d25o1.obsProc || undefined,
      cpfTrab: d25o1.cpfTrab, nmTrab: d25o1.nmTrab,
      dtPgto: d25o1.dtPgto,
      tpIR:     d25o1.temIR ? d25o1.tpIR : undefined,
      baseIR:   d25o1.temIR ? parseFlt(d25o1.baseIR) : undefined,
      impDevido: d25o1.temIR ? parseFlt(d25o1.impDevido) : undefined,
      infoCPMensal: d25o1.temCP ? d25o1.cpMensal.map(r => ({
        perRef: r.perRef,
        brBasCP: parseFlt(r.vrBcCP), vrBcCP: parseFlt(r.vrBcCP),
        vlrCPSeg: parseFlt(r.vrCPSeg), vrCPSeg: parseFlt(r.vrCPSeg),
        vlrCPEmp: parseFlt(r.vrCPEmp), vrCPEmp: parseFlt(r.vrCPEmp),
        vlrCPSat: parseFlt(r.vrCPSat), vrCPSat: parseFlt(r.vrCPSat),
      })) : undefined,
      infoCPDec: d25o1.temCP && d25o1.cpDec.length > 0 ? d25o1.cpDec.map(r => ({
        perRef: r.perRef,
        brBasCP: parseFlt(r.vrBcCP), vrBcCP: parseFlt(r.vrBcCP),
        vlrCPSeg: parseFlt(r.vrCPSeg), vrCPSeg: parseFlt(r.vrCPSeg),
        vlrCPEmp: parseFlt(r.vrCPEmp), vrCPEmp: parseFlt(r.vrCPEmp),
        vlrCPSat: parseFlt(r.vrCPSat), vrCPSat: parseFlt(r.vrCPSat),
      })) : undefined,
      temFGTS: d25o1.temFGTS,
      dtArqBase: d25o1.temFGTS ? d25o1.dtArqBase : undefined,
      percFGTS:  d25o1.temFGTS ? d25o1.percFGTS : undefined,
      vrBcFGTS:  d25o1.temFGTS ? parseFlt(d25o1.vrBcFGTS) : undefined,
      vrFGTS:    d25o1.temFGTS ? parseFlt(d25o1.vrFGTS) : undefined,
      tributacoes: (d25o1.tributacoes ?? []).length > 0 ? (d25o1.tributacoes ?? []) : undefined,
      tpInscEmpregador: d25o1.tpInsc || undefined,
    } : undefined;

    createTransmission.mutate({
      data: {
        cnpjEmpregador: (eventType === "S2500" ? d25.nrInsc : d25o1.nrInsc) || cnpj,
        ambiente, eventType,
        productionConfirmed: ambiente === "producao" && productionConfirmed,
        employeeIds: [], certificateId,
        formId: selectedFormId ?? undefined,
        s2500: s2500Payload,
        s2501: s2501Payload,
      } as Parameters<typeof createTransmission.mutate>[0]["data"],
    });
  }

  // ─── Success screen ────────────────────────────────────────────────────────
  if (successState) {
    const s2501Required = successState.wasS2500 && (successState.repercussao === "1" || successState.repercussao === "3");
    const s2501Optional = successState.wasS2500 && !s2501Required;

    const goToS2501 = () => {
      setEventType("S2501");
      set25o1(p => ({
        ...p,
        nrInsc: d25.nrInsc,
        nrProc: d25.nrProc,
        cpfTrab: d25.cpfTrab,
        nmTrab: d25.nmTrab,
        temIR: true,
        tpIR: selectedForm?.irTipo ?? "1",
        baseIR: selectedForm?.irBase ?? "",
        impDevido: selectedForm?.irImpDevido ?? "",
      }));
      setSuccessState(null);
      setStep(2);
    };

    return (
      <AppLayout title="Escrituração Concluída" actions={
        <Button variant="ghost" size="sm" asChild>
          <Link href="/transmissoes"><ArrowLeft className="h-3.5 w-3.5 mr-1.5" />Transmissões</Link>
        </Button>
      }>
        <div className="max-w-2xl space-y-4">
          {/* Success banner */}
          <div className="rounded-xl border border-green-200 bg-green-50 dark:bg-green-950/20 dark:border-green-800 p-8 text-center space-y-4">
            <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto" />
            <div>
              <h2 className="text-lg font-semibold text-green-800 dark:text-green-300">
                {successState.wasS2500 ? "S-2500 escriturado com sucesso!" : "S-2501 escriturado com sucesso!"}
              </h2>
              <p className="text-sm text-green-700 dark:text-green-400 mt-1">
                A transmissão #{successState.txId} foi criada e será processada.
              </p>
            </div>
            {!s2501Required && (
              <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                <Button asChild>
                  <Link href={`/transmissoes/${successState.txId}`}>Ver Transmissão</Link>
                </Button>
                {s2501Optional && (
                  <Button variant="outline" onClick={goToS2501}>
                    <Send className="h-4 w-4 mr-1.5" />
                    Escriturar S-2501 (opcional)
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* S-2501 obrigatório — destaque */}
          {s2501Required && (
            <div className="rounded-xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/20 p-6 space-y-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-amber-800 dark:text-amber-300 text-base">
                    S-2501 obrigatório — Repercussão {successState.repercussao}
                  </h3>
                  <p className="text-sm text-amber-700 dark:text-amber-400 mt-1">
                    {successState.repercussao === "1"
                      ? "Decisão com repercussão tributária e/ou FGTS — os rendimentos devem ser informados no S-2501."
                      : "Decisão com repercussão exclusiva para IR — os rendimentos devem ser informados no S-2501."}
                    {" "}O S-2501 deve ser escriturado antes de concluir este processo.
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <Button className="bg-amber-600 hover:bg-amber-700 text-white" onClick={goToS2501}>
                  <Send className="h-4 w-4 mr-1.5" />
                  Escriturar S-2501 agora
                </Button>
                <Button variant="outline" asChild>
                  <Link href={`/transmissoes/${successState.txId}`}>Ver S-2500 criado</Link>
                </Button>
              </div>
            </div>
          )}
        </div>
      </AppLayout>
    );
  }

  // ─── Wizard ────────────────────────────────────────────────────────────────
  return (
    <AppLayout title="Nova Escrituração" actions={
      <Button variant="ghost" size="sm" asChild>
        <Link href="/transmissoes"><ArrowLeft className="h-3.5 w-3.5 mr-1.5" />Voltar</Link>
      </Button>
    }>
      <AlertDialog open={productionConfirmOpen} onOpenChange={setProductionConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Confirmação obrigatória de produção
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <span className="block font-semibold text-foreground">
                Você está prestes a transmitir um evento REAL ao eSocial.
              </span>
              <span className="block">
                Esta ação não pode ser desfeita. O evento será enviado com <code>tpAmb=1</code> para os
                webservices de produção e poderá gerar efeitos legais, fiscais e trabalhistas.
              </span>
              <span className="block">
                Confirme somente depois de revisar os dados, o CNPJ, o trabalhador e o certificado digital.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                setProductionConfirmOpen(false);
                handleSubmit(true);
              }}
            >
              Confirmar transmissão REAL
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <div className="max-w-3xl">
        {/* Processo vinculado banner */}
        {selectedForm && step >= 1 && (
          <div className="mb-5 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 flex items-center gap-3 text-sm">
            <FileText className="h-4 w-4 text-primary shrink-0" />
            <div className="flex-1 min-w-0">
              <span className="font-medium text-primary">Processo: </span>
              <span>{selectedForm.nomeReclamante}</span>
              {selectedForm.cpfReclamante && <span className="text-muted-foreground ml-2">· CPF {selectedForm.cpfReclamante}</span>}
              {selectedForm.numeroProcesso && <span className="text-muted-foreground ml-2">· Proc. {selectedForm.numeroProcesso}</span>}
            </div>
          </div>
        )}

        <StepIndicator current={step} />

        {/* ── Step 0 — Identificação ── */}
        {step === 0 && (
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold">Identificação</CardTitle></CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-1.5">
                <Label>Tipo de Evento</Label>
                <div className="grid grid-cols-2 gap-3">
                  {([
                    { value: "S2500", label: "S-2500", sub: "Proc. Trab. — desligamento e vínculo" },
                    { value: "S2501", label: "S-2501", sub: "Contribuições previdenciárias" },
                  ] as const).map(opt => (
                    <button key={opt.value} type="button" onClick={() => setEventType(opt.value)}
                      className={cn("rounded-lg border-2 px-4 py-3.5 text-left transition-colors",
                        eventType === opt.value ? "border-primary bg-primary/5" : "border-border hover:border-primary/40")}>
                      <p className="text-sm font-bold">{opt.label}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{opt.sub}</p>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Cada evento é escriturado separadamente. Após o S-2500, será oferecida a opção de escriturar o S-2501.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label>CNPJ do Empregador</Label>
                <Input placeholder="00.000.000/0000-00" value={cnpj} onChange={e => setCnpj(e.target.value)} />
                <p className="text-xs text-muted-foreground">Pode ser preenchido automaticamente ao localizar o processo</p>
              </div>
              <div className="space-y-1.5">
                <Label>Ambiente</Label>
                <Select value={ambiente} onValueChange={setAmbiente}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="homologacao">Homologação (Testes)</SelectItem>
                    <SelectItem value="producao">Produção (Dados Reais)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── Step 1 — Localizar Processo ── */}
        {step === 1 && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Localizar Processo <span className="font-normal text-muted-foreground">(opcional)</span></CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Pesquise pelo CPF do autor da ação. Os dados do formulário pré-preenchem a escrituração. Você pode pular este passo e preencher tudo manualmente ou importar via planilha.
              </p>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-1.5">
                <Label>CPF do autor da ação (reclamante)</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Digite o CPF para buscar..." value={cpfSearch}
                    onChange={e => setCpfSearch(e.target.value)} className="pl-9" />
                </div>
              </div>

              {cpfSearch.replace(/\D/g, "").length >= 3 && (
                <div className="space-y-2">
                  {formsByCpf.length === 0 ? (
                    <div className="rounded-lg border border-dashed p-6 text-center">
                      <User className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
                      <p className="text-sm text-muted-foreground">Nenhum formulário encontrado para este CPF</p>
                    </div>
                  ) : (
                    <>
                      <p className="text-xs text-muted-foreground">{formsByCpf.length} formulário(s) encontrado(s)</p>
                      {formsByCpf.map(f => (
                        <button key={f.id} type="button" onClick={() => selectForm(f.id)}
                          className={cn("w-full text-left rounded-lg border-2 px-4 py-3.5 transition-colors",
                            selectedFormId === f.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/40")}>
                          <div className="flex items-start gap-3">
                            <FileText className={cn("h-4 w-4 mt-0.5 shrink-0", selectedFormId === f.id ? "text-primary" : "text-muted-foreground")} />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold">{f.nomeReclamante}</p>
                              <p className="text-xs text-muted-foreground">CPF: {f.cpfReclamante}</p>
                              <div className="flex gap-3 mt-1 flex-wrap">
                                {f.numeroProcesso && <span className="text-xs text-muted-foreground">Proc: {f.numeroProcesso}</span>}
                                {f.cliente && <span className="text-xs px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">{f.cliente}</span>}
                                {f.incidenciaFGTS && <span className="text-xs text-amber-700 font-medium">FGTS: {f.incidenciaFGTS}</span>}
                              </div>
                            </div>
                            {selectedFormId === f.id && <Check className="h-4 w-4 text-primary shrink-0" />}
                          </div>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}

              {selectedForm && (
                <div className="rounded-lg bg-muted/20 border border-border p-4 space-y-2 text-xs">
                  <p className="font-semibold text-sm">Dados do formulário selecionado</p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    <div><span className="text-muted-foreground">Nome: </span><span className="font-medium">{selectedForm.nomeReclamante}</span></div>
                    <div><span className="text-muted-foreground">CPF: </span><span>{selectedForm.cpfReclamante}</span></div>
                    {selectedForm.dataAdmissao && <div><span className="text-muted-foreground">Admissão: </span><span>{selectedForm.dataAdmissao}</span></div>}
                    {selectedForm.dataDesligamento && <div><span className="text-muted-foreground">Desligamento: </span><span>{selectedForm.dataDesligamento}</span></div>}
                    {selectedForm.tipoContrato && <div><span className="text-muted-foreground">Contrato: </span><span>{selectedForm.tipoContrato}</span></div>}
                    {selectedForm.motivoDesligamento && <div><span className="text-muted-foreground">Motivo: </span><span>{selectedForm.motivoDesligamento}</span></div>}
                    {selectedForm.incidenciaFGTS && (
                      <div className="col-span-2 mt-1 rounded px-2 py-1 bg-amber-50 border border-amber-200 text-amber-800">
                        <span className="font-bold">FGTS: </span>{selectedForm.incidenciaFGTS}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {!cpfSearch && !selectedForm && (
                <div className="rounded-lg border border-dashed p-6 text-center">
                  <Search className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">Digite o CPF do autor da ação para pesquisar</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* ── Step 2 — Escrituração ── */}
        {step === 2 && (
          <div className="space-y-4">
            <FGTSBanner incidencia={selectedForm?.incidenciaFGTS} />
            <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-2.5 text-xs text-muted-foreground">
              Todos os campos abaixo correspondem exatamente ao layout oficial do evento{" "}
              <span className="font-semibold text-foreground">{eventType === "S2500" ? "S-2500 (evtProcTrab)" : "S-2501 (evtCP)"}</span>{" "}
              no eSocial. Os dados foram pré-preenchidos a partir do formulário e podem ser editados.
            </div>
            {eventType === "S2500"
              ? <EscrituracaoS2500 d25={d25} set25={set25} />
              : <EscrituracaoS2501 d25o1={d25o1} set25o1={set25o1} />}
          </div>
        )}

        {/* ── Step 3 — Certificado ── */}
        {step === 3 && (
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold">Certificado Digital & Confirmação</CardTitle></CardHeader>
            <CardContent className="space-y-5">
              <FGTSBanner incidencia={selectedForm?.incidenciaFGTS} />
              <div className="space-y-1.5">
                <Label>Certificado A1 (.pfx)</Label>
                {!certs || certs.length === 0 ? (
                  <div className="rounded-md border border-dashed p-4 flex items-center gap-2 text-sm text-muted-foreground">
                    <ShieldCheck className="h-4 w-4" />Nenhum certificado cadastrado.{" "}
                    <Link href="/certificados" className="text-primary hover:underline">Adicionar</Link>
                  </div>
                ) : (
                  <Select value={certificateId ? String(certificateId) : ""} onValueChange={v => setCertificateId(Number(v))}>
                    <SelectTrigger><SelectValue placeholder="Selecione o certificado" /></SelectTrigger>
                    <SelectContent>
                      {certs.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name} — {c.cpf}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Summary */}
              <div className="rounded-lg bg-muted/30 border p-4 space-y-2 text-sm">
                <p className="font-semibold mb-3">Resumo da Escrituração</p>
                <div className="flex justify-between"><span className="text-muted-foreground">Evento</span><span className="font-medium">{eventType === "S2500" ? "S-2500 (evtProcTrab)" : "S-2501 (evtCP)"}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">CNPJ Empregador</span><span className="font-mono text-xs">{(eventType === "S2500" ? d25.nrInsc : d25o1.nrInsc) || cnpj}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Processo</span><span>{(eventType === "S2500" ? d25.nrProc : d25o1.nrProc) || "—"}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Trabalhador</span><span>{(eventType === "S2500" ? d25.nmTrab : d25o1.nmTrab) || "—"}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Ambiente</span>
                  <span className={cn("font-medium", ambiente === "producao" ? "text-destructive" : "text-amber-600")}>
                    {ambiente === "producao" ? "Produção" : "Homologação"}
                  </span>
                </div>
                {eventType === "S2500" && d25.bcBases.length > 0 && (
                  <div className="flex justify-between"><span className="text-muted-foreground">Competências</span><span>{d25.bcBases.length} competência(s)</span></div>
                )}
                {eventType === "S2501" && d25o1.dtPgto && (
                  <div className="flex justify-between"><span className="text-muted-foreground">Mês de Pagamento</span><span className="font-medium text-primary">{d25o1.dtPgto}</span></div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Validation error panel — shown when the server rejects creation (422) */}
        {validationError && step === STEPS.length - 1 && (
          <div className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 p-4 space-y-2">
            <div className="flex items-center gap-2 text-destructive font-semibold text-sm">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Transmissão bloqueada — corrija os campos abaixo antes de enviar
            </div>
            <pre className="text-xs text-destructive/90 whitespace-pre-wrap break-words font-mono leading-relaxed">
              {validationError}
            </pre>
            <Button variant="ghost" size="sm" className="text-xs text-muted-foreground h-7" onClick={() => setValidationError(null)}>
              Fechar
            </Button>
          </div>
        )}

        {/* Navigation */}
        <div className="flex justify-between mt-6">
          {step > 0 ? (
            <Button variant="outline" onClick={() => setStep(s => s - 1)}>
              <ArrowLeft className="h-4 w-4 mr-1.5" />Voltar
            </Button>
          ) : (
            <Button variant="outline" asChild><Link href="/transmissoes"><ArrowLeft className="h-4 w-4 mr-1.5" />Cancelar</Link></Button>
          )}

          {step < STEPS.length - 1 ? (
            <div className="flex gap-2">
              {step === 1 && !selectedFormId && (
                <Button variant="ghost" onClick={() => setStep(s => s + 1)}>
                  Pular
                </Button>
              )}
              <Button onClick={() => {
                if (step === 0 && !cnpj.trim()) {
                  // Allow without CNPJ, will be filled from form
                }
                setStep(s => s + 1);
              }}>
                Próximo<ArrowRight className="h-4 w-4 ml-1.5" />
              </Button>
            </div>
          ) : (
            <Button onClick={() => handleSubmit()} disabled={createTransmission.isPending}>
              {createTransmission.isPending ? "Enviando..." : (
                <><Send className="h-4 w-4 mr-1.5" />Escriturar e Transmitir</>
              )}
            </Button>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
