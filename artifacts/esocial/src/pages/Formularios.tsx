import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useListProcessForms, getListProcessFormsQueryKey, useDeleteProcessForm } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  PlusCircle, FileText, Trash2, ArrowRight, ClipboardList,
  Search, CheckCircle2, Clock, Upload, FileSpreadsheet, AlertCircle, Download,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Papa from "papaparse";
import * as XLSX from "xlsx";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function fmtDate(iso: string) {
  try { return new Date(iso).toLocaleDateString("pt-BR"); } catch { return iso; }
}
function fmtBrl(v: string | number | undefined | null) {
  const n = Number(String(v ?? "").replace(",", "."));
  if (isNaN(n)) return "—";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

interface Escritorio { id: number; nome: string; clienteId: number; }
interface ClienteAdmin { id: number; nome: string; }

async function apiFetch<T>(path: string): Promise<T[]> {
  const res = await fetch(`${BASE}${path}`, { credentials: "include" });
  if (!res.ok) return [];
  return res.json() as Promise<T[]>;
}

function StatusBadgeForm({ transmissionId }: { transmissionId: number | null | undefined }) {
  if (transmissionId) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="h-3 w-3" />
        Escriturado
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 border border-amber-200">
      <Clock className="h-3 w-3" />
      Aguardando transmissão
    </span>
  );
}

function EventBadge({ categoria }: { categoria: string | null | undefined }) {
  if (!categoria) return null;
  const color =
    categoria === "S-2500" ? "bg-blue-500/10 text-blue-700 border-blue-200" :
    categoria === "S-2501" ? "bg-violet-500/10 text-violet-700 border-violet-200" :
    "bg-slate-500/10 text-slate-700 border-slate-200";
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold border", color)}>
      {categoria}
    </span>
  );
}

// ── Mapeamento: texto da pergunta (MS Forms) → nome interno do campo ────────
// Chaves são normalizadas (trim + sem \r\n) antes da busca.
const FORMS_HEADER_MAP: Record<string, string> = {
  "Qual o escritório informante?": "escritorio",
  "Qual o número do processo?": "numero_processo",
  "Qual o tipo de Ação?": "tipo_acao",
  "Qual o nome do Reclamante?": "nome_trabalhador",
  "Qual o CPF do Reclamante?": "cpf_trabalhador",
  "Qual a razão social do declarante/parte?": "razao_social_declarante",
  "Qual o tipo de Inscrição do cliente?": "tipo_inscricao_declarante",
  "Qual o CNPJ do cliente?": "cnpj_declarante",
  "Qual a Unidade de Negócio do cliente?": "unidade_negocio_declarante",
  "Qual a divisão do cliente?": "unidade_negocio_declarante",
  "Qual tipo de Processo?": "tipo_processo",
  "Qual a razão social da reclamada principal?": "razao_social_reclamada",
  "Qual o tipo de Inscrição da reclamada principal?": "tipo_inscricao_reclamada",
  "Qual o CNPJ da reclamada principal?": "cnpj_reclamada",
  "Qual a data da distribuição da ação?": "data_distribuicao",
  "Qual a fase atual do processo?": "fase_atual",
  "Qual a comarca do processo?": "comarca",
  "Qual a UF do processo?": "uf",
  "Qual a vara que o processo tramitou?": "vara",
  "Qual a razão social do sindicato?": "razao_social_sindicato",
  "Qual o CNPJ do sindicato?": "cnpj_sindicato",
  "Qual a razão social do cliente?": "razao_social_cliente",
  "Qual o tipo de Inscrição do cliente?2": "tipo_inscricao_cliente",
  "Qual o CNPJ do cliente?2": "cnpj_cliente",
  "Qual a Unidade de Negócio do cliente?2": "unidade_negocio_cliente",
  "Qual a divisão do cliente?2": "unidade_negocio_cliente",
  "Data da Conciliação CCP  ou NINTER": "data_conciliacao",
  "Data da Conciliação CCP ou NINTER": "data_conciliacao",
  "Âmbito da Conciliação CCP ou NINTER": "ambito_conciliacao",
  "Qual o gatilho identificado para transmissão do S-2500?": "gatilho_s2500",
  "Qual o gatilho identificado para transmissão do S-2500?2": "gatilho_s2500_secundario",
  "Qual a obrigação deferida?": "obrigacao_deferida",
  "Qual o prazo deferido?": "prazo_deferido",
  "Qual o gatilho identificado para transmissão do S-2501?": "gatilho_s2501",
  "Qual estratégia Processual será adotada quanto aos cálculos homologados?": "estrategia_calculos",
  "Qual a estratégia que será adotada para quitação das contribuições previdenciárias, fiscais e FGTS?": "estrategia_quitacao",
  "O pagamento das contribuições previdenciárias, fiscais e FGTS poderá seguir o fluxo normal do eSocial?": "fluxo_normal_esocial",
  "Qual a data deferida pelo juízo para pagamento da contribuições previdenciárias, fiscais e FGTS?": "data_pagamento_contribuicoes",
  "Qual a data da sentença/homologação?": "data_sentenca_homologacao",
  "Qual o regime trabalhista?": "regime_trabalhista",
  "Qual o regime previdenciário?": "regime_previdenciario",
  "É contrato de tempo parcial?": "tempo_parcial",
  "Qual tipo de contrato de trabalho?": "tipo_contrato",
  "Qual a data de admissão?": "data_admissao",
  "Qual o status do contrato de trabalho do reclamante?": "status_contrato",
  "Qual a data de demissão": "data_desligamento",
  "Qual o motivo do desligamento?": "motivo_desligamento",
  "Qual a data do Aviso Prévio?": "data_aviso_previo",
  "Foi deferida a reintegração?": "reintegracao",
  "Data da Reintegração": "data_reintegracao",
  "Foi deferida unicidade contratual?": "unicidade_contratual",
  "Data de início da unicidade contratual": "data_unicidade_contratual",
  "Foi deferida sucessão empresarial?": "sucessao_empresarial",
  "Data de início da sucessão empresarial": "data_sucessao_empresarial",
  "Foi deferido reconhecimento de categoria de empregado diferente da cadastrada pelo declarante?": "reconhecimento_categoria",
  "Novo CBO da função reconhecida": "novo_cbo",
  "Qual a repercussão do processo?": "repercussao_processo",
  "Competência Inicial": "competencia_inicial",
  "Competência Final": "competencia_final",
  "Gostaria de deixar uma sugestão ou registrar alguma dúvida ou observação quanto ao processo?": "observacoes",
  "Adicionar o link para upload da integra do processo": "link_integra",
};

// Campos que vêm como número serial do Excel → AAAA-MM-DD
const DATE_FIELDS = new Set([
  "data_distribuicao", "data_sentenca_homologacao", "data_admissao",
  "data_desligamento", "data_aviso_previo", "data_reintegracao",
  "data_unicidade_contratual", "data_sucessao_empresarial",
  "data_conciliacao", "data_pagamento_contribuicoes",
]);

// Campos que vêm como número serial do Excel → MM/AAAA
const COMPETENCIA_FIELDS = new Set(["competencia_inicial", "competencia_final"]);

function excelSerialToDate(serial: number): string {
  const d = new Date((serial - 25569) * 86400 * 1000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function excelSerialToCompetencia(serial: number): string {
  const d = new Date((serial - 25569) * 86400 * 1000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${mm}/${yyyy}`;
}

/** Detecta se um header usa o formato de perguntas do Forms */
function isMsFormsFormat(headers: string[]): boolean {
  return headers.some((h) => FORMS_HEADER_MAP[h.trim().replace(/\r\n/g, "")] !== undefined);
}

/**
 * Normaliza uma linha do MS Forms:
 * - mapeia cabeçalho de pergunta → nome interno
 * - converte seriais de data do Excel
 * - deriva categoriaEvento a partir dos gatilhos
 */
function normalizeFormsRow(
  raw: Record<string, string | number>,
  convertDates: boolean,
): Record<string, string> {
  const out: Record<string, string> = {};

  for (const [rawKey, rawVal] of Object.entries(raw)) {
    const key = rawKey.trim().replace(/\r\n/g, "");
    const field = FORMS_HEADER_MAP[key];
    if (!field) continue; // ignora colunas desconhecidas (ID, e-mail, etc.)

    let val = String(rawVal ?? "").trim();

    if (convertDates && typeof rawVal === "number" && rawVal > 0) {
      if (DATE_FIELDS.has(field)) {
        val = excelSerialToDate(rawVal);
      } else if (COMPETENCIA_FIELDS.has(field)) {
        val = excelSerialToCompetencia(rawVal);
      }
    }

    out[field] = val;
  }

  // Deriva tipo_evento a partir dos gatilhos (se não foi definido explicitamente)
  if (!out.tipo_evento) {
    const g2500 = (out.gatilho_s2500 ?? "").trim();
    const g2501 = (out.gatilho_s2501 ?? "").trim();
    if (g2500) out.tipo_evento = "S-2500";
    else if (g2501) out.tipo_evento = "S-2501";
  }

  return out;
}

// Perguntas do Forms — ordem padrão (modelo Syngenta) para o template
// Remove variantes antigas/duplicadas, mantém apenas a nomenclatura canônica
const FORMS_QUESTIONS = Object.keys(FORMS_HEADER_MAP).filter(
  (q) =>
    q !== "Data da Conciliação CCP ou NINTER" &&
    q !== "Qual a Unidade de Negócio do cliente?" &&
    q !== "Qual a Unidade de Negócio do cliente?2",
);

function downloadModeloPlanilha() {
  const exemplos = [
    {
      "Qual o escritório informante?": "Peixoto & Cury",
      "Qual o número do processo?": "0001234-56.2023.5.02.0001",
      "Qual o tipo de Ação?": "1 - Processo judicial",
      "Qual o nome do Reclamante?": "João da Silva Santos",
      "Qual o CPF do Reclamante?": "123.456.789-00",
      "Qual a razão social do declarante/parte?": "Empresa ABC Ltda",
      "Qual o tipo de Inscrição do cliente?": "1 - CNPJ",
      "Qual o CNPJ do cliente?": "00.000.000/0001-00",
      "Qual a divisão do cliente?": "SE",
      "Qual tipo de Processo?": "1 - Próprio",
      "Qual a razão social da reclamada principal?": "",
      "Qual o tipo de Inscrição da reclamada principal?": "",
      "Qual o CNPJ da reclamada principal?": "",
      "Qual a data da distribuição da ação?": "2023-01-15",
      "Qual a fase atual do processo?": "4 - Execução",
      "Qual a comarca do processo?": "5020411",
      "Qual a UF do processo?": "SP",
      "Qual a vara que o processo tramitou?": "Vara Única",
      "Qual a razão social do sindicato?": "",
      "Qual o CNPJ do sindicato?": "",
      "Qual a razão social do cliente?": "Empresa ABC Ltda",
      "Qual o tipo de Inscrição do cliente?2": "1 - CNPJ",
      "Qual o CNPJ do cliente?2": "00.000.000/0001-00",
      "Qual a divisão do cliente?2": "SE",
      "Data da Conciliação CCP  ou NINTER": "",
      "Âmbito da Conciliação CCP ou NINTER": "",
      "Qual o gatilho identificado para transmissão do S-2500?": "3 - TRÂNSITO EM JULGADO DA DECISÃO HOMOLOGATÓRIA DE CÁLCULOS (TOTAL/PARCIAL)",
      "Qual o gatilho identificado para transmissão do S-2500?2": "",
      "Qual a obrigação deferida?": "",
      "Qual o prazo deferido?": "",
      "Qual o gatilho identificado para transmissão do S-2501?": "2 - PAGAMENTO DE EXECUÇÃO - COM INCIDÊNCIA DE INSS, IR E FGTS",
      "Qual estratégia Processual será adotada quanto aos cálculos homologados?": "1 - SEM OPOSIÇÃO DE EMBARGOS/RECURSOS - QUITAÇÃO TOTAL",
      "Qual a estratégia que será adotada para quitação das contribuições previdenciárias, fiscais e FGTS?": "3 - PAGAMENTO EM GUIAS PRÓPRIAS - DARF",
      "O pagamento das contribuições previdenciárias, fiscais e FGTS poderá seguir o fluxo normal do eSocial?": "1 - SIM, PODEMOS AGUARDAR",
      "Qual a data deferida pelo juízo para pagamento da contribuições previdenciárias, fiscais e FGTS?": "",
      "Qual a data da sentença/homologação?": "2023-12-10",
      "Qual o regime trabalhista?": "1 - CLT",
      "Qual o regime previdenciário?": "1 - Regime Geral de Previdência Social - RGPS",
      "É contrato de tempo parcial?": "0 - Não é contrato em tempo parcial",
      "Qual tipo de contrato de trabalho?": "1 - Prazo indeterminado",
      "Qual a data de admissão?": "2018-06-01",
      "Qual o status do contrato de trabalho do reclamante?": "3 - Desligado",
      "Qual a data de demissão": "2023-08-31",
      "Qual o motivo do desligamento?": "2 - Rescisão sem justa causa, por iniciativa do empregador",
      "Qual a data do Aviso Prévio?": "2023-08-31",
      "Foi deferida a reintegração?": "Não",
      "Data da Reintegração": "",
      "Foi deferida unicidade contratual?": "Não",
      "Data de início da unicidade contratual": "",
      "Foi deferida sucessão empresarial?": "Não",
      "Data de início da sucessão empresarial": "",
      "Foi deferido reconhecimento de categoria de empregado diferente da cadastrada pelo declarante?": "Não",
      "Novo CBO da função reconhecida": "",
      "Qual a repercussão do processo?": "1 - Decisão com pagamento de verbas de natureza remuneratória",
      "Competência Inicial": "01/2023",
      "Competência Final": "08/2023",
      "Gostaria de deixar uma sugestão ou registrar alguma dúvida ou observação quanto ao processo?": "",
      "Adicionar o link para upload da integra do processo": "",
    },
    {
      "Qual o escritório informante?": "Peixoto & Cury",
      "Qual o número do processo?": "0002345-67.2023.5.15.0030",
      "Qual o tipo de Ação?": "1 - Processo judicial",
      "Qual o nome do Reclamante?": "Maria Oliveira Costa",
      "Qual o CPF do Reclamante?": "987.654.321-00",
      "Qual a razão social do declarante/parte?": "Empresa XYZ SA",
      "Qual o tipo de Inscrição do cliente?": "1 - CNPJ",
      "Qual o CNPJ do cliente?": "11.111.111/0001-00",
      "Qual a divisão do cliente?": "CP",
      "Qual tipo de Processo?": "1 - Próprio",
      "Qual a razão social da reclamada principal?": "",
      "Qual o tipo de Inscrição da reclamada principal?": "",
      "Qual o CNPJ da reclamada principal?": "",
      "Qual a data da distribuição da ação?": "2023-02-20",
      "Qual a fase atual do processo?": "4 - Execução",
      "Qual a comarca do processo?": "1500800",
      "Qual a UF do processo?": "RJ",
      "Qual a vara que o processo tramitou?": "2ª Vara do Trabalho",
      "Qual a razão social do sindicato?": "",
      "Qual o CNPJ do sindicato?": "",
      "Qual a razão social do cliente?": "Empresa XYZ SA",
      "Qual o tipo de Inscrição do cliente?2": "1 - CNPJ",
      "Qual o CNPJ do cliente?2": "11.111.111/0001-00",
      "Qual a divisão do cliente?2": "CP",
      "Data da Conciliação CCP  ou NINTER": "",
      "Âmbito da Conciliação CCP ou NINTER": "",
      "Qual o gatilho identificado para transmissão do S-2500?": "",
      "Qual o gatilho identificado para transmissão do S-2500?2": "",
      "Qual a obrigação deferida?": "",
      "Qual o prazo deferido?": "",
      "Qual o gatilho identificado para transmissão do S-2501?": "2 - PAGAMENTO DE EXECUÇÃO - COM INCIDÊNCIA DE INSS, IR E FGTS",
      "Qual estratégia Processual será adotada quanto aos cálculos homologados?": "1 - SEM OPOSIÇÃO DE EMBARGOS/RECURSOS - QUITAÇÃO TOTAL",
      "Qual a estratégia que será adotada para quitação das contribuições previdenciárias, fiscais e FGTS?": "1 - RECOLHIMENTO NA GPS/GRF",
      "O pagamento das contribuições previdenciárias, fiscais e FGTS poderá seguir o fluxo normal do eSocial?": "1 - SIM, PODEMOS AGUARDAR",
      "Qual a data deferida pelo juízo para pagamento da contribuições previdenciárias, fiscais e FGTS?": "",
      "Qual a data da sentença/homologação?": "2023-11-05",
      "Qual o regime trabalhista?": "1 - CLT",
      "Qual o regime previdenciário?": "1 - Regime Geral de Previdência Social - RGPS",
      "É contrato de tempo parcial?": "0 - Não é contrato em tempo parcial",
      "Qual tipo de contrato de trabalho?": "1 - Prazo indeterminado",
      "Qual a data de admissão?": "2015-01-10",
      "Qual o status do contrato de trabalho do reclamante?": "3 - Desligado",
      "Qual a data de demissão": "2023-07-15",
      "Qual o motivo do desligamento?": "4 - Rescisão indireta, por iniciativa do empregado",
      "Qual a data do Aviso Prévio?": "2023-07-15",
      "Foi deferida a reintegração?": "Não",
      "Data da Reintegração": "",
      "Foi deferida unicidade contratual?": "Não",
      "Data de início da unicidade contratual": "",
      "Foi deferida sucessão empresarial?": "Não",
      "Data de início da sucessão empresarial": "",
      "Foi deferido reconhecimento de categoria de empregado diferente da cadastrada pelo declarante?": "Não",
      "Novo CBO da função reconhecida": "",
      "Qual a repercussão do processo?": "1 - Decisão com pagamento de verbas de natureza remuneratória",
      "Competência Inicial": "01/2023",
      "Competência Final": "07/2023",
      "Gostaria de deixar uma sugestão ou registrar alguma dúvida ou observação quanto ao processo?": "",
      "Adicionar o link para upload da integra do processo": "",
    },
  ];

  // Gera XLSX com os textos das perguntas como cabeçalho
  const ws = XLSX.utils.json_to_sheet(exemplos, { header: FORMS_QUESTIONS });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Formulários");
  XLSX.writeFile(wb, "modelo_formularios_s2500_s2501.xlsx");
}

const REQUIRED_COLS = ["nome_trabalhador", "cpf_trabalhador"];

type CsvRow = Record<string, string>;

function calcTotals(rows: CsvRow[]) {
  let totalS2500 = 0;
  let totalS2501 = 0;
  for (const r of rows) {
    const baseDec = parseFloat((r.base_decimo_terceiro ?? "0").replace(",", ".")) || 0;
    const vrDec   = parseFloat((r.vr_decimo_terceiro   ?? "0").replace(",", ".")) || 0;
    const impIR   = parseFloat((r.imp_devido_ir        ?? "0").replace(",", ".")) || 0;
    totalS2500 += baseDec;
    totalS2501 += vrDec + impIR;
  }
  return { totalS2500, totalS2501 };
}

export default function Formularios() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [searchCpf, setSearchCpf] = useState("");
  const [filterCliente, setFilterCliente] = useState("__all__");
  const [filterEscritorio, setFilterEscritorio] = useState("__all__");
  const [filterStatus, setFilterStatus] = useState("__all__");
  const [filterTipo, setFilterTipo] = useState("__all__");

  const [clientes, setClientes] = useState<ClienteAdmin[]>([]);
  const [escritorios, setEscritorios] = useState<Escritorio[]>([]);

  // CSV import state
  const [importOpen, setImportOpen] = useState(false);
  const [importFileName, setImportFileName] = useState("");
  const [importRows, setImportRows] = useState<CsvRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [importErrors, setImportErrors] = useState<string[]>([]);

  useEffect(() => {
    apiFetch<ClienteAdmin>("/api/admin/clientes").then(setClientes).catch(() => {});
    apiFetch<Escritorio>("/api/admin/escritorios").then(setEscritorios).catch(() => {});
  }, []);

  const { data: forms, isLoading } = useListProcessForms({}, {
    query: { queryKey: getListProcessFormsQueryKey() },
  });

  const deleteMutation = useDeleteProcessForm({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListProcessFormsQueryKey() });
        toast({ title: "Formulário excluído" });
      },
      onError: () => toast({ title: "Erro ao excluir", variant: "destructive" }),
    },
  });

  const filtered = (forms ?? []).filter((f) => {
    if (filterCliente !== "__all__" && f.cliente !== filterCliente) return false;
    if (filterEscritorio !== "__all__" && f.escritorioInformante !== filterEscritorio) return false;
    if (filterStatus === "aguardando" && f.transmissionId) return false;
    if (filterStatus === "escriturado" && !f.transmissionId) return false;
    if (filterTipo === "S-2500" && f.categoriaEvento !== "S-2500") return false;
    if (filterTipo === "S-2501" && f.categoriaEvento !== "S-2501") return false;
    if (searchCpf.trim()) {
      const normalized = searchCpf.replace(/\D/g, "");
      const formCpf = (f.cpfReclamante ?? "").replace(/\D/g, "");
      if (!formCpf.includes(normalized)) return false;
    }
    return true;
  });

  const escritoriosFiltrados = filterCliente === "__all__"
    ? escritorios
    : escritorios.filter((e) => {
        const c = clientes.find((c) => c.nome === filterCliente);
        return c ? e.clienteId === c.id : true;
      });

  const totalAguardando = (forms ?? []).filter((f) => !f.transmissionId).length;
  const totalEscriturado = (forms ?? []).filter((f) => !!f.transmissionId).length;
  const total2500 = (forms ?? []).filter((f) => f.categoriaEvento === "S-2500").length;
  const total2501 = (forms ?? []).filter((f) => f.categoriaEvento === "S-2501").length;

  const hasFilters = filterCliente !== "__all__" || filterEscritorio !== "__all__" || filterStatus !== "__all__" || searchCpf.trim() !== "";

  // Import handlers — aceita XLSX (formato Forms) e CSV
  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    setImportErrors([]);
    setImportRows([]);

    const isXlsx = file.name.toLowerCase().endsWith(".xlsx") || file.name.toLowerCase().endsWith(".xls");

    if (isXlsx) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const data = ev.target?.result;
        if (!data) return;
        const wb = XLSX.read(data, { type: "array" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        // Lê células como raw para preservar números seriais de data
        const rawRows = XLSX.utils.sheet_to_json<Record<string, string | number>>(ws, { defval: "" });

        const firstHeaders = Object.keys(rawRows[0] ?? {});
        const isFormsFormat = isMsFormsFormat(firstHeaders);

        let rows: CsvRow[];
        if (isFormsFormat) {
          rows = rawRows.map((r) => normalizeFormsRow(r, true));
        } else {
          rows = rawRows.map((r) =>
            Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v)]))
          );
        }

        const errs: string[] = [];
        const normalizedHeaders = Object.keys(rows[0] ?? {});
        for (const col of REQUIRED_COLS) {
          if (!normalizedHeaders.includes(col)) errs.push(`Campo obrigatório ausente: "${col}"`);
        }
        setImportErrors(errs);
        setImportRows(rows);
      };
      reader.readAsArrayBuffer(file);
    } else {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          const rawRows = results.data as Record<string, string>[];
          const firstHeaders = Object.keys(rawRows[0] ?? {});
          const isFormsFormat = isMsFormsFormat(firstHeaders);

          const rows: CsvRow[] = isFormsFormat
            ? rawRows.map((r) => normalizeFormsRow(r, false))
            : rawRows;

          const errs: string[] = [];
          const normalizedHeaders = Object.keys(rows[0] ?? {});
          for (const col of REQUIRED_COLS) {
            if (!normalizedHeaders.includes(col)) errs.push(`Campo obrigatório ausente: "${col}"`);
          }
          setImportErrors(errs);
          setImportRows(rows);
        },
      });
    }
  }

  const isNovoFormato = importRows.length > 0 && Object.keys(importRows[0]).includes("competencia");

  function calcUnicosTrabalhadores(rows: CsvRow[]) {
    const cpfs = new Set(rows.map((r) => (r.cpf_trabalhador ?? r.cpf ?? "").trim()));
    return cpfs.size;
  }

  async function handleImport() {
    if (importRows.length === 0 || importErrors.length > 0) return;
    setImporting(true);
    try {
      const res = await fetch(`${BASE}/api/process-forms/import`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: importRows }),
      });
      const result = await res.json() as { imported: number; errors: string[] };
      qc.invalidateQueries({ queryKey: getListProcessFormsQueryKey() });
      toast({
        title: `${result.imported} formulário(s) importado(s)`,
        description: result.errors.length > 0 ? `${result.errors.length} erro(s) encontrado(s)` : undefined,
      });
      setImportOpen(false);
      setImportRows([]);
      setImportFileName("");
      setImportErrors([]);
    } catch {
      toast({ title: "Erro ao importar planilha", variant: "destructive" });
    } finally {
      setImporting(false);
    }
  }

  const { totalS2500, totalS2501 } = calcTotals(importRows);

  // Tabs by tipo
  const TIPO_TABS = [
    { value: "__all__", label: "Todos" },
    { value: "S-2500", label: `S-2500${total2500 > 0 ? ` (${total2500})` : ""}` },
    { value: "S-2501", label: `S-2501${total2501 > 0 ? ` (${total2501})` : ""}` },
  ];

  return (
    <AppLayout
      title="Formulários de Processo"
      actions={
        <div className="flex items-center gap-2">
          <Dialog open={importOpen} onOpenChange={(o) => { setImportOpen(o); if (!o) { setImportRows([]); setImportFileName(""); setImportErrors([]); } }}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <FileSpreadsheet className="h-3.5 w-3.5 mr-1.5" />
                Importar Planilha
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Importar Planilha S-2500 / S-2501</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 mt-2">
                <div className="rounded-md bg-muted/30 border border-border p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-foreground">Formato da planilha</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs gap-1.5"
                      onClick={downloadModeloPlanilha}
                    >
                      <Download className="h-3 w-3" />
                      Baixar Modelo
                    </Button>
                  </div>
                  <p className="text-muted-foreground">
                    Mesmo formato da exportação do <strong className="text-foreground">Microsoft Forms</strong>: uma linha por processo, cada pergunta em sua própria coluna. O sistema reconhece os cabeçalhos automaticamente e converte as datas.
                  </p>
                  <p className="text-muted-foreground">
                    <span className="font-medium text-foreground">Tipo de evento: </span>
                    derivado automaticamente — se "Gatilho S-2500" estiver preenchido → S-2500; se apenas "Gatilho S-2501" → S-2501.
                  </p>
                  <p className="text-amber-700 font-medium">Aceita .xlsx e .csv · Datas convertidas automaticamente de serial Excel</p>
                </div>

                <div
                  className="border-2 border-dashed border-border rounded-md p-6 text-center cursor-pointer hover:border-primary transition-colors"
                  onClick={() => fileRef.current?.click()}
                >
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={handleFileSelect}
                  />
                  {importFileName ? (
                    <div className="space-y-1">
                      <FileSpreadsheet className="h-6 w-6 text-primary mx-auto" />
                      <p className="text-sm font-medium">{importFileName}</p>
                      <p className="text-xs text-muted-foreground">{importRows.length} linha(s) encontrada(s)</p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <Upload className="h-6 w-6 text-muted-foreground mx-auto" />
                      <p className="text-sm text-muted-foreground">Clique para selecionar arquivo (.xlsx ou .csv)</p>
                    </div>
                  )}
                </div>

                {importErrors.length > 0 && (
                  <div className="rounded-md bg-destructive/10 border border-destructive/20 p-3 space-y-1">
                    {importErrors.map((err, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs text-destructive">
                        <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                        {err}
                      </div>
                    ))}
                  </div>
                )}

                {importRows.length > 0 && importErrors.length === 0 && (
                  <>
                    {/* Summary cards */}
                    {isNovoFormato ? (
                      <div className="grid grid-cols-3 gap-3">
                        <div className="rounded-lg border border-border bg-muted/20 p-3 text-center">
                          <p className="text-xs text-muted-foreground">Linhas</p>
                          <p className="text-xl font-bold text-foreground">{importRows.length}</p>
                        </div>
                        <div className="rounded-lg border border-blue-200 bg-blue-500/5 p-3 text-center">
                          <p className="text-xs text-blue-600 font-medium">Trabalhadores</p>
                          <p className="text-base font-bold text-blue-700">{calcUnicosTrabalhadores(importRows)}</p>
                          <p className="text-[10px] text-blue-500">formulários a criar</p>
                        </div>
                        <div className="rounded-lg border border-emerald-200 bg-emerald-500/5 p-3 text-center">
                          <p className="text-xs text-emerald-600 font-medium">Formato</p>
                          <p className="text-sm font-bold text-emerald-700">Novo</p>
                          <p className="text-[10px] text-emerald-500">por competência</p>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-3">
                        <div className="rounded-lg border border-border bg-muted/20 p-3 text-center">
                          <p className="text-xs text-muted-foreground">Registros</p>
                          <p className="text-xl font-bold text-foreground">{importRows.length}</p>
                        </div>
                        <div className="rounded-lg border border-blue-200 bg-blue-500/5 p-3 text-center">
                          <p className="text-xs text-blue-600 font-medium">Total S-2500</p>
                          <p className="text-base font-bold text-blue-700">R$ {fmtBrl(totalS2500)}</p>
                          <p className="text-[10px] text-blue-500">Σ base 13º</p>
                        </div>
                        <div className="rounded-lg border border-violet-200 bg-violet-500/5 p-3 text-center">
                          <p className="text-xs text-violet-600 font-medium">Total S-2501</p>
                          <p className="text-base font-bold text-violet-700">R$ {fmtBrl(totalS2501)}</p>
                          <p className="text-[10px] text-violet-500">Σ vr_13º + IR</p>
                        </div>
                      </div>
                    )}

                    {/* Preview table */}
                    <div className="rounded-md border border-border overflow-auto max-h-64">
                      <table className="w-full text-xs min-w-max">
                        <thead>
                          <tr className="border-b border-border bg-muted/40 sticky top-0">
                            {Object.keys(importRows[0]).map((col) => (
                              <th key={col} className={cn(
                                "px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap",
                                REQUIRED_COLS.includes(col) ? "text-foreground font-semibold" : ""
                              )}>
                                {col}{REQUIRED_COLS.includes(col) ? " *" : ""}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {importRows.slice(0, 20).map((row, i) => (
                            <tr key={i} className="hover:bg-muted/20">
                              {Object.values(row).map((val, j) => (
                                <td key={j} className="px-3 py-1.5 whitespace-nowrap text-foreground/80">{val || "—"}</td>
                              ))}
                            </tr>
                          ))}
                          {importRows.length > 20 && (
                            <tr>
                              <td colSpan={Object.keys(importRows[0]).length} className="px-3 py-2 text-xs text-muted-foreground text-center">
                                + {importRows.length - 20} linha(s) não exibida(s)
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                <Button
                  className="w-full"
                  disabled={importRows.length === 0 || importErrors.length > 0 || importing}
                  onClick={handleImport}
                >
                  {importing ? "Importando..." : `Importar ${importRows.length} formulário(s)`}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
          <Button size="sm" asChild>
            <Link href="/formularios/novo">
              <PlusCircle className="h-3.5 w-3.5 mr-1.5" />
              Novo Formulário
            </Link>
          </Button>
        </div>
      }
    >
      {/* Tabs por tipo de evento */}
      <div className="flex items-center gap-1 mb-5 border-b border-border">
        {TIPO_TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => setFilterTipo(tab.value)}
            className={cn(
              "px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
              filterTipo === tab.value
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap gap-3 mb-5 p-4 rounded-lg border border-border bg-muted/20">
        <div className="relative flex-1 min-w-[160px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="CPF do autor da ação"
            value={searchCpf}
            onChange={(e) => setSearchCpf(e.target.value)}
            className="pl-8 h-9 text-sm"
          />
        </div>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="h-9 min-w-[190px] text-sm">
            <SelectValue placeholder="Todos os status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todos os status</SelectItem>
            <SelectItem value="aguardando">
              <span className="flex items-center gap-1.5">
                <Clock className="h-3 w-3 text-amber-600" />
                Aguardando transmissão {totalAguardando > 0 && `(${totalAguardando})`}
              </span>
            </SelectItem>
            <SelectItem value="escriturado">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                Escriturado {totalEscriturado > 0 && `(${totalEscriturado})`}
              </span>
            </SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterCliente} onValueChange={(v) => { setFilterCliente(v); setFilterEscritorio("__all__"); }}>
          <SelectTrigger className="h-9 min-w-[160px] text-sm">
            <SelectValue placeholder="Todos os clientes" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todos os clientes</SelectItem>
            {clientes.map((c) => <SelectItem key={c.id} value={c.nome}>{c.nome}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterEscritorio} onValueChange={setFilterEscritorio}>
          <SelectTrigger className="h-9 min-w-[160px] text-sm">
            <SelectValue placeholder="Todos os escritórios" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todos os escritórios</SelectItem>
            {escritoriosFiltrados.map((e) => <SelectItem key={e.id} value={e.nome}>{e.nome}</SelectItem>)}
          </SelectContent>
        </Select>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={() => { setSearchCpf(""); setFilterCliente("__all__"); setFilterEscritorio("__all__"); setFilterStatus("__all__"); }}>
            Limpar filtros
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="text-sm text-muted-foreground">Carregando...</div>
      ) : !forms || forms.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center">
            <ClipboardList className="h-8 w-8 text-muted-foreground" />
          </div>
          <div>
            <p className="font-medium text-foreground">Nenhum formulário cadastrado</p>
            <p className="text-sm text-muted-foreground mt-1">Clique em "Novo Formulário" ou importe uma planilha para começar</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <FileSpreadsheet className="h-4 w-4 mr-2" />Importar Planilha
            </Button>
            <Button asChild>
              <Link href="/formularios/novo"><PlusCircle className="h-4 w-4 mr-2" />Novo Formulário</Link>
            </Button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Search className="h-10 w-10 text-muted-foreground/20 mb-3" />
          <p className="text-sm font-medium text-foreground/60">Nenhum formulário encontrado</p>
          <p className="text-xs text-muted-foreground mt-1">Tente ajustar os filtros de busca</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((f) => (
            <Card key={f.id} className="border-border hover:border-primary/30 transition-colors">
              <CardContent className="p-0">
                <div className="flex items-center gap-4 px-5 py-4">
                  <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                    <FileText className="h-4 w-4 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium text-sm truncate">{f.nomeReclamante}</p>
                      <EventBadge categoria={f.categoriaEvento} />
                      <StatusBadgeForm transmissionId={f.transmissionId} />
                    </div>
                    <div className="flex items-center gap-3 mt-1 flex-wrap">
                      <span className="text-xs text-muted-foreground">CPF: {f.cpfReclamante}</span>
                      {f.numeroProcesso && <span className="text-xs text-muted-foreground">Proc: {f.numeroProcesso}</span>}
                      {f.baseDecimoTerceiro && (
                        <span className="text-xs text-muted-foreground">
                          13º base: R$ {fmtBrl(f.baseDecimoTerceiro)}
                        </span>
                      )}
                      {f.irImpDevido && (
                        <span className="text-xs text-muted-foreground">
                          IR: R$ {fmtBrl(f.irImpDevido)}
                        </span>
                      )}
                      {f.cliente && (
                        <span className={cn("text-xs px-1.5 py-0.5 rounded-full font-medium bg-primary/10 text-primary")}>
                          {f.cliente}
                        </span>
                      )}
                      {f.escritorioInformante && (
                        <span className="text-xs text-muted-foreground">Esc: {f.escritorioInformante}</span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs text-muted-foreground">{fmtDate(f.createdAt)}</p>
                    {f.transmissionId && (
                      <Link href={`/transmissoes/${f.transmissionId}`} className="text-xs text-primary hover:underline">
                        Ver transmissão
                      </Link>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => {
                        if (confirm(`Excluir formulário de ${f.nomeReclamante}?`)) {
                          deleteMutation.mutate({ id: f.id });
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                      <Link href={`/formularios/${f.id}`}><ArrowRight className="h-4 w-4" /></Link>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
