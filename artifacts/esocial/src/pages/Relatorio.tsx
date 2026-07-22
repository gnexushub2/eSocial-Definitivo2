import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  FileSpreadsheet, Download, Filter, RefreshCw,
  FileText, CheckCircle2, Clock, AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import AppLayout from "@/components/layout/AppLayout";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// ─── Types ──────────────────────────────────────────────────────────────────

interface ResumoRow {
  "ID Formulário": number;
  "ID Transmissão": string | number;
  "Cliente": string;
  "Escritório": string;
  "Trabalhador (Formulário)": string;
  "CPF (Formulário)": string;
  "Trabalhador (Escrituração)": string;
  "CPF (Escrituração)": string;
  "Nº Processo": string;
  "Origem": string;
  "Data Decisão": string;
  "Tipo Evento": string;
  "Competência Inicial": string;
  "Competência Final": string;
  "Escriturado": string;
  "Status Transmissão": string;
  "Protocolo eSocial": string;
  "Consulta Status": string;
  "Ambiente": string;
  "CNPJ Empregador": string;
  "Data/Hora Importação": string;
  "Data Transmissão": string;
  "Data Envio": string;
}

interface RelatorioDados {
  total: number;
  resumo: ResumoRow[];
  formularioDetalhado: Record<string, unknown>[];
  competencias: Record<string, unknown>[];
  basesS2500: Record<string, unknown>[];
  tributacoes: Record<string, unknown>[];
}

// ─── Filtros ────────────────────────────────────────────────────────────────

interface Filtros {
  cliente: string;
  escritorio: string;
  dataInicio: string;
  dataFim: string;
  dataDecisaoInicio: string;
  dataDecisaoFim: string;
  eventType: string;
  status: string;
}

const FILTROS_VAZIOS: Filtros = {
  cliente: "", escritorio: "",
  dataInicio: "", dataFim: "",
  dataDecisaoInicio: "", dataDecisaoFim: "",
  eventType: "", status: "",
};

// ─── Fetch ──────────────────────────────────────────────────────────────────

interface RelatorioOpcoes {
  clientes: string[];
  escritorios: string[];
}

async function fetchOpcoes(): Promise<RelatorioOpcoes> {
  const res = await fetch(`${BASE}/api/relatorio/opcoes`, { credentials: "include" });
  if (!res.ok) return { clientes: [], escritorios: [] };
  return res.json() as Promise<RelatorioOpcoes>;
}

async function fetchRelatorio(filtros: Filtros): Promise<RelatorioDados> {
  const params = new URLSearchParams();
  if (filtros.cliente    && filtros.cliente    !== "__todos__") params.set("cliente", filtros.cliente);
  if (filtros.escritorio && filtros.escritorio !== "__todos__") params.set("escritorio", filtros.escritorio);
  if (filtros.dataInicio)         params.set("dataInicio", filtros.dataInicio);
  if (filtros.dataFim)            params.set("dataFim", filtros.dataFim);
  if (filtros.dataDecisaoInicio)  params.set("dataDecisaoInicio", filtros.dataDecisaoInicio);
  if (filtros.dataDecisaoFim)     params.set("dataDecisaoFim", filtros.dataDecisaoFim);
  if (filtros.eventType && filtros.eventType !== "Todos") params.set("eventType", filtros.eventType);
  if (filtros.status    && filtros.status    !== "Todos") params.set("status", filtros.status);
  const res = await fetch(`${BASE}/api/relatorio/dados?${params.toString()}`, { credentials: "include" });
  if (!res.ok) throw new Error("Erro ao buscar dados do relatório");
  return res.json() as Promise<RelatorioDados>;
}

// ─── Status badge ────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
    sent:             { label: "Enviado",          variant: "default" },
    xml_generated:    { label: "XML Gerado",        variant: "secondary" },
    pending:          { label: "Pendente",          variant: "secondary" },
    error:            { label: "Erro",              variant: "destructive" },
    "Não transmitido":{ label: "Não transmitido",  variant: "outline" },
  };
  const cfg = map[status] ?? { label: status, variant: "outline" };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

function EscrituradoBadge({ val }: { val: string }) {
  return val === "Sim"
    ? <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-700">Sim</Badge>
    : <Badge variant="outline" className="text-muted-foreground">Não</Badge>;
}

// ─── XLSX export ─────────────────────────────────────────────────────────────

function exportarXlsx(dados: RelatorioDados, filtros: Filtros) {
  const wb = XLSX.utils.book_new();
  const addSheet = (data: Record<string, unknown>[], nome: string) => {
    const ws = XLSX.utils.json_to_sheet(data.length > 0 ? data : [{}]);
    XLSX.utils.book_append_sheet(wb, ws, nome);
  };

  addSheet(dados.resumo as unknown as Record<string, unknown>[], "Resumo");
  addSheet(dados.formularioDetalhado, "Formulário Detalhado");
  addSheet(dados.competencias, "Competências (Form)");
  addSheet(dados.basesS2500, "Bases S-2500");
  addSheet(dados.tributacoes, "Tributações S-2501");

  const meta = [
    { "Gerado em": new Date().toLocaleString("pt-BR") },
    { "Filtro Cliente": filtros.cliente || "(todos)" },
    { "Filtro Escritório": filtros.escritorio || "(todos)" },
    { "Período (Importação)": `${filtros.dataInicio || "—"} a ${filtros.dataFim || "—"}` },
    { "Período (Decisão)": `${filtros.dataDecisaoInicio || "—"} a ${filtros.dataDecisaoFim || "—"}` },
    { "Tipo Evento": filtros.eventType || "(todos)" },
    { "Status": filtros.status || "(todos)" },
    { "Total de registros": dados.total },
  ];
  const wsMeta = XLSX.utils.json_to_sheet(meta, { header: ["Gerado em"] });
  XLSX.utils.book_append_sheet(wb, wsMeta, "Metadados");

  const datahora = new Date().toISOString().slice(0, 16).replace("T", "_").replace(":", "-");
  XLSX.writeFile(wb, `relatorio_esocial_${datahora}.xlsx`);
}

// ─── PDF export ───────────────────────────────────────────────────────────────

function exportarPdf(dados: RelatorioDados, filtros: Filtros) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const now = new Date().toLocaleString("pt-BR");

  // ── Cabeçalho ──────────────────────────────────────────────────────────────
  doc.setFillColor(17, 24, 39);   // gray-900
  doc.rect(0, 0, pageW, 20, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("Auditoria eSocial — Relatório Consolidado", 14, 9);

  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  const subtitle: string[] = [];
  if (filtros.cliente)           subtitle.push(`Cliente: ${filtros.cliente}`);
  if (filtros.escritorio)        subtitle.push(`Escritório: ${filtros.escritorio}`);
  if (filtros.dataDecisaoInicio || filtros.dataDecisaoFim)
    subtitle.push(`Decisão: ${filtros.dataDecisaoInicio || "—"} a ${filtros.dataDecisaoFim || "—"}`);
  if (filtros.dataInicio || filtros.dataFim)
    subtitle.push(`Importação: ${filtros.dataInicio || "—"} a ${filtros.dataFim || "—"}`);
  if (subtitle.length > 0) doc.text(subtitle.join("   ·   "), 14, 15);

  doc.setTextColor(200, 200, 200);
  doc.text(`Gerado em ${now}   ·   ${dados.total} registro${dados.total !== 1 ? "s" : ""}`, pageW - 14, 15, { align: "right" });

  // ── Resumo por status ──────────────────────────────────────────────────────
  const sim   = dados.resumo.filter(r => r["Escriturado"] === "Sim").length;
  const nao   = dados.resumo.filter(r => r["Escriturado"] === "Não").length;
  const erros = dados.resumo.filter(r => r["Status Transmissão"] === "error").length;

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");

  const stats = [
    { label: "Total", val: dados.total, color: [55, 65, 81] as [number,number,number] },
    { label: "Escriturados", val: sim,  color: [5, 150, 105] as [number,number,number] },
    { label: "Não escriturados", val: nao, color: [217, 119, 6] as [number,number,number] },
    { label: "Erros", val: erros, color: [220, 38, 38] as [number,number,number] },
  ];
  let sx = 14;
  for (const s of stats) {
    doc.setFillColor(...s.color);
    doc.roundedRect(sx, 23, 45, 10, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(String(s.val), sx + 22.5, 29.5, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.text(s.label, sx + 22.5, 32.5, { align: "center" });
    sx += 50;
  }

  // ── Tabela principal ───────────────────────────────────────────────────────
  const headers = [
    "ID", "Data/Hora\nImportação", "Data\nDecisão", "Escritório", "Nº Processo",
    "Reclamante", "CPF", "Cliente", "Tipo\nEvento", "Comp.\nIni", "Comp.\nFim",
    "Escriturado", "Status Transm.", "Protocolo eSocial",
  ];

  const body = dados.resumo.map(r => [
    String(r["ID Formulário"]),
    r["Data/Hora Importação"],
    r["Data Decisão"] || "—",
    r["Escritório"] || "—",
    r["Nº Processo"] || "—",
    r["Trabalhador (Formulário)"],
    r["CPF (Formulário)"],
    r["Cliente"] || "—",
    r["Tipo Evento"] || "—",
    r["Competência Inicial"] || "—",
    r["Competência Final"] || "—",
    r["Escriturado"],
    r["Status Transmissão"],
    r["Protocolo eSocial"] || "—",
  ]);

  autoTable(doc, {
    startY: 36,
    head: [headers],
    body,
    theme: "grid",
    styles: {
      fontSize: 6.5,
      cellPadding: 1.5,
      overflow: "linebreak",
      valign: "middle",
    },
    headStyles: {
      fillColor: [17, 24, 39],
      textColor: 255,
      fontStyle: "bold",
      fontSize: 6.5,
      halign: "center",
    },
    columnStyles: {
      0:  { cellWidth: 8,  halign: "center" },
      1:  { cellWidth: 22 },
      2:  { cellWidth: 16, halign: "center" },
      3:  { cellWidth: 28 },
      4:  { cellWidth: 24 },
      5:  { cellWidth: 32 },
      6:  { cellWidth: 20, font: "courier", fontSize: 6 },
      7:  { cellWidth: 28 },
      8:  { cellWidth: 14, halign: "center" },
      9:  { cellWidth: 13, halign: "center" },
      10: { cellWidth: 13, halign: "center" },
      11: { cellWidth: 16, halign: "center" },
      12: { cellWidth: 20, halign: "center" },
      13: { cellWidth: "auto" },
    },
    willDrawCell: (data) => {
      // Color "Escriturado" column
      if (data.section === "body" && data.column.index === 11) {
        const val = data.cell.raw as string;
        if (val === "Sim") {
          doc.setFillColor(209, 250, 229);   // green-100
          doc.setTextColor(6, 95, 70);        // green-800
        } else {
          doc.setFillColor(255, 251, 235);   // amber-50
          doc.setTextColor(146, 64, 14);     // amber-800
        }
      }
      if (data.section === "body" && data.column.index === 12) {
        const val = data.cell.raw as string;
        if (val === "sent")          { doc.setFillColor(209, 250, 229); doc.setTextColor(6, 95, 70); }
        else if (val === "error")    { doc.setFillColor(254, 226, 226); doc.setTextColor(153, 27, 27); }
        else if (val === "pending")  { doc.setFillColor(254, 243, 199); doc.setTextColor(146, 64, 14); }
        else                         { doc.setFillColor(243, 244, 246); doc.setTextColor(75, 85, 99); }
      }
      // Zebra stripes
      if (data.section === "body" && data.column.index !== 11 && data.column.index !== 12) {
        if (data.row.index % 2 === 1) doc.setFillColor(249, 250, 251);
      }
    },
    // Rodapé de paginação
    didDrawPage: (data) => {
      const pageCount = (doc.internal as unknown as { getNumberOfPages(): number }).getNumberOfPages();
      const pageNum = data.pageNumber;
      doc.setFontSize(7);
      doc.setTextColor(150);
      doc.setFont("helvetica", "normal");
      doc.text(
        `Página ${pageNum} de ${pageCount}   ·   Gnexus eSocial`,
        pageW / 2,
        doc.internal.pageSize.getHeight() - 4,
        { align: "center" },
      );
    },
    margin: { top: 36, left: 5, right: 5, bottom: 10 },
  });

  const datahora = new Date().toISOString().slice(0, 16).replace("T", "_").replace(":", "-");
  doc.save(`relatorio_esocial_${datahora}.pdf`);
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function Relatorio() {
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS);
  const [filtrosAtivos, setFiltrosAtivos] = useState<Filtros>(FILTROS_VAZIOS);

  const { data: opcoes } = useQuery({
    queryKey: ["relatorio-opcoes"],
    queryFn: fetchOpcoes,
    staleTime: 60_000,
  });

  const { data, isLoading, isError, refetch } = useQuery<RelatorioDados>({
    queryKey: ["relatorio", filtrosAtivos],
    queryFn: () => fetchRelatorio(filtrosAtivos),
    staleTime: 30_000,
  });

  const set = (k: keyof Filtros) => (v: string) =>
    setFiltros(f => ({ ...f, [k]: v }));

  const aplicar = () => setFiltrosAtivos({ ...filtros });
  const limpar  = () => { setFiltros(FILTROS_VAZIOS); setFiltrosAtivos(FILTROS_VAZIOS); };

  const resumo = data?.resumo ?? [];
  const totais = {
    formularios:    data?.total ?? 0,
    escriturados:   resumo.filter(r => r["Escriturado"] === "Sim").length,
    naoEscriturados:resumo.filter(r => r["Escriturado"] === "Não").length,
    erros:          resumo.filter(r => r["Status Transmissão"] === "error").length,
  };

  return (
    <AppLayout>
    <div className="space-y-6 max-w-full">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Relatório Consolidado</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Extraia formulários e escriturações em XLSX ou PDF — por cliente e período
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => data && exportarXlsx(data, filtrosAtivos)}
            disabled={!data || data.total === 0 || isLoading}
            className="gap-2"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Exportar XLSX
          </Button>
          <Button
            onClick={() => data && exportarPdf(data, filtrosAtivos)}
            disabled={!data || data.total === 0 || isLoading}
            className="gap-2"
          >
            <FileText className="h-4 w-4" />
            Exportar PDF
            {data && data.total > 0 && (
              <Badge variant="secondary" className="ml-1 text-xs">{data.total}</Badge>
            )}
          </Button>
        </div>
      </div>

      {/* Filtros */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Filter className="h-4 w-4" /> Filtros
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {/* Cliente — dropdown */}
            <div className="space-y-1.5">
              <Label className="text-xs">Cliente</Label>
              <Select
                value={filtros.cliente || "__todos__"}
                onValueChange={v => set("cliente")(v === "__todos__" ? "" : v)}
              >
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue placeholder="Todos os clientes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__todos__">Todos os clientes</SelectItem>
                  {(opcoes?.clientes ?? []).map(c => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Escritório — dropdown */}
            <div className="space-y-1.5">
              <Label className="text-xs">Escritório</Label>
              <Select
                value={filtros.escritorio || "__todos__"}
                onValueChange={v => set("escritorio")(v === "__todos__" ? "" : v)}
              >
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue placeholder="Todos os escritórios" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__todos__">Todos os escritórios</SelectItem>
                  {(opcoes?.escritorios ?? []).map(e => (
                    <SelectItem key={e} value={e}>{e}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Data da Decisão — período */}
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">Data da Decisão — de</Label>
              <Input
                type="date"
                value={filtros.dataDecisaoInicio}
                onChange={e => set("dataDecisaoInicio")(e.target.value)}
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">Data da Decisão — até</Label>
              <Input
                type="date"
                value={filtros.dataDecisaoFim}
                onChange={e => set("dataDecisaoFim")(e.target.value)}
                className="h-8 text-sm"
              />
            </div>

            {/* Data de importação */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Importação — de</Label>
              <Input
                type="date"
                value={filtros.dataInicio}
                onChange={e => set("dataInicio")(e.target.value)}
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Importação — até</Label>
              <Input
                type="date"
                value={filtros.dataFim}
                onChange={e => set("dataFim")(e.target.value)}
                className="h-8 text-sm"
              />
            </div>

            {/* Tipo evento */}
            <div className="space-y-1.5">
              <Label className="text-xs">Tipo evento</Label>
              <Select value={filtros.eventType || "Todos"} onValueChange={v => set("eventType")(v === "Todos" ? "" : v)}>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Todos">Todos</SelectItem>
                  <SelectItem value="S2500">S-2500</SelectItem>
                  <SelectItem value="S2501">S-2501</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Status */}
            <div className="space-y-1.5">
              <Label className="text-xs">Status transmissão</Label>
              <Select value={filtros.status || "Todos"} onValueChange={v => set("status")(v === "Todos" ? "" : v)}>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Todos">Todos</SelectItem>
                  <SelectItem value="pending">Pendente</SelectItem>
                  <SelectItem value="xml_generated">XML Gerado</SelectItem>
                  <SelectItem value="sent">Enviado</SelectItem>
                  <SelectItem value="error">Erro</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex gap-2">
            <Button size="sm" onClick={aplicar} disabled={isLoading}>
              {isLoading ? <RefreshCw className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
              Aplicar filtros
            </Button>
            <Button size="sm" variant="outline" onClick={limpar}>Limpar</Button>
          </div>
        </CardContent>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Formulários",      value: totais.formularios,     icon: FileText,     color: "text-blue-600" },
          { label: "Escriturados",     value: totais.escriturados,    icon: CheckCircle2, color: "text-emerald-600" },
          { label: "Não escriturados", value: totais.naoEscriturados, icon: Clock,        color: "text-amber-600" },
          { label: "Erros",            value: totais.erros,           icon: AlertCircle,  color: "text-red-600" },
        ].map(s => (
          <Card key={s.label}>
            <CardContent className="p-4 flex items-center gap-3">
              <s.icon className={`h-8 w-8 ${s.color}`} />
              <div>
                <p className="text-2xl font-bold">{isLoading ? "…" : s.value}</p>
                <p className="text-xs text-muted-foreground">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Prévia da tabela */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-medium">
              Prévia — Resumo
              {data && (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {data.total} registro{data.total !== 1 ? "s" : ""}
                  {data.total > 25 ? " · exibindo 25 primeiros" : ""}
                </span>
              )}
            </CardTitle>
            <Button size="sm" variant="ghost" onClick={() => void refetch()} disabled={isLoading}>
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Separator />
          {isError && (
            <div className="p-6 text-center text-sm text-destructive">
              Erro ao carregar os dados. Verifique os filtros e tente novamente.
            </div>
          )}
          {!isError && (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="text-xs">
                    <TableHead className="w-10">#</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Escritório</TableHead>
                    <TableHead>Trabalhador</TableHead>
                    <TableHead>CPF</TableHead>
                    <TableHead>Nº Processo</TableHead>
                    <TableHead>Data Decisão</TableHead>
                    <TableHead>Evento</TableHead>
                    <TableHead>Comp. Ini.</TableHead>
                    <TableHead>Comp. Fim</TableHead>
                    <TableHead>Escriturado</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Protocolo</TableHead>
                    <TableHead>Data/Hora Importação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <TableRow key={i}>
                        {Array.from({ length: 14 }).map((__, j) => (
                          <TableCell key={j}>
                            <div className="h-3.5 bg-muted animate-pulse rounded w-full" />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  ) : resumo.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={14} className="text-center text-sm text-muted-foreground py-8">
                        Nenhum registro encontrado com os filtros atuais.
                      </TableCell>
                    </TableRow>
                  ) : (
                    resumo.slice(0, 25).map((row, i) => (
                      <TableRow key={i} className="text-xs">
                        <TableCell className="text-muted-foreground">{row["ID Formulário"]}</TableCell>
                        <TableCell className="max-w-[110px] truncate" title={row["Cliente"]}>{row["Cliente"] || "—"}</TableCell>
                        <TableCell className="max-w-[110px] truncate" title={row["Escritório"]}>{row["Escritório"] || "—"}</TableCell>
                        <TableCell className="max-w-[130px] truncate" title={row["Trabalhador (Formulário)"]}>{row["Trabalhador (Formulário)"]}</TableCell>
                        <TableCell className="font-mono">{row["CPF (Formulário)"]}</TableCell>
                        <TableCell className="max-w-[100px] truncate" title={row["Nº Processo"]}>{row["Nº Processo"] || "—"}</TableCell>
                        <TableCell>{row["Data Decisão"] || "—"}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">{row["Tipo Evento"] || "—"}</Badge>
                        </TableCell>
                        <TableCell>{row["Competência Inicial"] || "—"}</TableCell>
                        <TableCell>{row["Competência Final"] || "—"}</TableCell>
                        <TableCell><EscrituradoBadge val={row["Escriturado"]} /></TableCell>
                        <TableCell><StatusBadge status={row["Status Transmissão"]} /></TableCell>
                        <TableCell className="font-mono text-[10px]">{row["Protocolo eSocial"] || "—"}</TableCell>
                        <TableCell className="text-muted-foreground whitespace-nowrap">{row["Data/Hora Importação"]}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Info XLSX abas */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Download className="h-4 w-4" />
            Conteúdo do XLSX
            <span className="text-xs font-normal text-muted-foreground">(5 abas)</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2 text-xs">
            {[
              { nome: "Resumo", desc: "1 linha por processo — form + escrituração lado a lado" },
              { nome: "Formulário Detalhado", desc: "Todos os campos do formulário do cliente" },
              { nome: "Competências (Form)", desc: "BC CP e FGTS por competência conforme informado" },
              { nome: "Bases S-2500", desc: "bcBases efetivamente escriturados no S-2500" },
              { nome: "Tributações S-2501", desc: "calcTrib e códigos de receita do S-2501" },
            ].map((aba, i) => (
              <div key={aba.nome} className="flex items-start gap-2 bg-muted/50 rounded px-3 py-2 min-w-[200px]">
                <span className="font-medium text-foreground shrink-0">Aba {i + 1}:</span>
                <div>
                  <p className="font-medium text-foreground">{aba.nome}</p>
                  <p className="text-muted-foreground">{aba.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
    </AppLayout>
  );
}
