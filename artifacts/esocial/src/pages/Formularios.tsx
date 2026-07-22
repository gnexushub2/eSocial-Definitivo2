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

const CSV_COLUMNS_NOVO = [
  "nome_trabalhador", "cpf_trabalhador", "competencia",
  "base_cp_remuneracao", "base_cp_decimo_terceiro",
  "preencher_fgts", "base_fgts", "base_fgts_sefip", "base_fgts_anterior",
  "tipo_evento", "numero_processo", "data_nascimento",
  "data_admissao", "data_desligamento", "motivo_desligamento", "tipo_contrato", "aviso_previo",
  "tipo_inscricao_estabelecimento", "numero_inscricao_estabelecimento", "repercussao_processo",
  "base_ir", "imp_devido_ir", "tipo_ir", "cliente", "escritorio",
];

const CSV_COLUMNS_LEGADO = [
  "tipo_evento", "nome_trabalhador", "cpf_trabalhador", "data_nascimento",
  "numero_processo", "data_admissao", "data_desligamento", "motivo_desligamento",
  "tipo_contrato", "aviso_previo", "competencia_inicial", "competencia_final",
  "base_decimo_terceiro", "vr_decimo_terceiro", "base_ir", "imp_devido_ir", "tipo_ir",
  "cliente", "escritorio",
];

const REQUIRED_COLS = ["nome_trabalhador", "cpf_trabalhador"];

function downloadModeloPlanilha() {
  const colunas = [
    "tipo_evento", "nome_trabalhador", "cpf_trabalhador", "data_nascimento",
    "numero_processo", "data_admissao", "data_desligamento", "motivo_desligamento",
    "tipo_contrato", "aviso_previo", "competencia",
    "base_cp_remuneracao", "base_cp_decimo_terceiro",
    "preencher_fgts", "base_fgts", "base_fgts_sefip", "base_fgts_anterior",
    "preencher_fgts_dec", "base_fgts_dec", "base_fgts_dec_sefip", "base_fgts_dec_anterior",
    "tipo_inscricao_estabelecimento", "numero_inscricao_estabelecimento",
    "base_ir", "imp_devido_ir", "tipo_ir", "cliente", "escritorio",
  ];

  const exemplos = [
    [
      "S-2500", "João da Silva Santos", "123.456.789-00", "1985-03-15",
      "0001234-56.2023.5.02.0001", "2018-06-01", "2023-08-31", "Sem justa causa",
      "Prazo indeterminado", "Indenizado", "01/2023",
      "12500.00", "12500.00",
      "Não", "", "", "",
      "Não", "", "", "",
      "CNPJ", "00.000.000/0001-00",
      "", "", "", "Empresa ABC Ltda", "Escritório SP",
    ],
    [
      "S-2500", "João da Silva Santos", "123.456.789-00", "1985-03-15",
      "0001234-56.2023.5.02.0001", "2018-06-01", "2023-08-31", "Sem justa causa",
      "Prazo indeterminado", "Indenizado", "02/2023",
      "12500.00", "0.00",
      "Sim", "12500.00", "0.00", "0.00",
      "Não", "", "", "",
      "CNPJ", "00.000.000/0001-00",
      "", "", "", "Empresa ABC Ltda", "Escritório SP",
    ],
    [
      "S-2501", "Maria Oliveira Costa", "987.654.321-00", "1990-07-22",
      "0002345-67.2023.5.15.0030", "2015-01-10", "2023-07-15", "Rescisão indireta",
      "Prazo indeterminado", "Trabalhado", "01/2023",
      "8333.33", "8333.33",
      "Sim", "8333.33", "0.00", "0.00",
      "Não", "", "", "",
      "CNPJ", "11.111.111/0001-00",
      "25000.00", "3750.00", "RRA", "Empresa XYZ SA", "Escritório RJ",
    ],
  ];

  const escape = (v: string) => (v.includes(",") || v.includes('"') || v.includes("\n"))
    ? `"${v.replace(/"/g, '""')}"` : v;

  const header = colunas.map(escape).join(",");
  const linhas = exemplos.map((row) => row.map(escape).join(","));
  const csv = [header, ...linhas].join("\r\n");

  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "modelo_formularios_s2500_s2501.csv";
  a.click();
  URL.revokeObjectURL(url);
}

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

  // CSV import handlers
  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    setImportErrors([]);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const rows = results.data as CsvRow[];
        const errs: string[] = [];
        const headers = Object.keys(rows[0] ?? {});
        for (const col of REQUIRED_COLS) {
          if (!headers.includes(col)) errs.push(`Coluna obrigatória ausente: "${col}"`);
        }
        setImportErrors(errs);
        setImportRows(rows);
      },
    });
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
                  <p className="text-muted-foreground">Uma linha por <strong className="text-foreground">competência por trabalhador</strong>. Linhas com mesmo CPF são agrupadas automaticamente em um único formulário.</p>
                  <p className="text-muted-foreground">
                    <span className="font-medium text-foreground">Obrigatórias (*): </span>
                    nome_trabalhador, cpf_trabalhador, competencia (MM/AAAA)
                  </p>
                  <p className="text-muted-foreground">
                    <span className="font-medium text-foreground">Valores por competência: </span>
                    base_cp_remuneracao, base_cp_decimo_terceiro, preencher_fgts (Sim/Não),
                    base_fgts, base_fgts_sefip, base_fgts_anterior,
                    preencher_fgts_dec (Sim/Não), base_fgts_dec, base_fgts_dec_sefip, base_fgts_dec_anterior
                  </p>
                  <p className="text-muted-foreground">
                    <span className="font-medium text-foreground">Contrato: </span>
                    tipo_inscricao_estabelecimento, numero_inscricao_estabelecimento
                  </p>
                  <p className="text-muted-foreground">
                    <span className="font-medium text-foreground">Processo: </span>
                    tipo_evento (S-2500 ou S-2501), numero_processo, data_nascimento, data_admissao,
                    data_desligamento, motivo_desligamento, tipo_contrato, aviso_previo,
                    base_ir, imp_devido_ir, tipo_ir, cliente, escritorio
                  </p>
                  <p className="text-amber-700 font-medium">Datas: AAAA-MM-DD | Competências: MM/AAAA | Cada campo em sua própria coluna</p>
                </div>

                <div
                  className="border-2 border-dashed border-border rounded-md p-6 text-center cursor-pointer hover:border-primary transition-colors"
                  onClick={() => fileRef.current?.click()}
                >
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".csv,.txt"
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
                      <p className="text-sm text-muted-foreground">Clique para selecionar arquivo CSV</p>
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
