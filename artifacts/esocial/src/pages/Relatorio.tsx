import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as XLSX from "xlsx";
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
  "Tipo Evento": string;
  "Competência Inicial": string;
  "Competência Final": string;
  "Status Transmissão": string;
  "Protocolo eSocial": string;
  "Consulta Status": string;
  "Ambiente": string;
  "CNPJ Empregador": string;
  "Data Formulário": string;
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
  eventType: string;
  status: string;
}

const FILTROS_VAZIOS: Filtros = {
  cliente: "", escritorio: "", dataInicio: "", dataFim: "", eventType: "", status: "",
};

// ─── Fetch ──────────────────────────────────────────────────────────────────

async function fetchRelatorio(filtros: Filtros): Promise<RelatorioDados> {
  const params = new URLSearchParams();
  if (filtros.cliente)    params.set("cliente", filtros.cliente);
  if (filtros.escritorio) params.set("escritorio", filtros.escritorio);
  if (filtros.dataInicio) params.set("dataInicio", filtros.dataInicio);
  if (filtros.dataFim)    params.set("dataFim", filtros.dataFim);
  if (filtros.eventType && filtros.eventType !== "Todos") params.set("eventType", filtros.eventType);
  if (filtros.status    && filtros.status    !== "Todos") params.set("status", filtros.status);
  const res = await fetch(`/api/relatorio/dados?${params.toString()}`, { credentials: "include" });
  if (!res.ok) throw new Error("Erro ao buscar dados do relatório");
  return res.json() as Promise<RelatorioDados>;
}

// ─── Status badge ────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
    sent:     { label: "Enviado",          variant: "default" },
    pending:  { label: "Pendente",         variant: "secondary" },
    error:    { label: "Erro",             variant: "destructive" },
    "Não transmitido": { label: "Não transmitido", variant: "outline" },
  };
  const cfg = map[status] ?? { label: status, variant: "outline" };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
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

  // Aba de metadados
  const meta = [
    { "Gerado em": new Date().toLocaleString("pt-BR") },
    { "Filtro Cliente": filtros.cliente || "(todos)" },
    { "Filtro Escritório": filtros.escritorio || "(todos)" },
    { "Período": `${filtros.dataInicio || "—"} a ${filtros.dataFim || "—"}` },
    { "Tipo Evento": filtros.eventType || "(todos)" },
    { "Status": filtros.status || "(todos)" },
    { "Total de registros": dados.total },
  ];
  const wsMeta = XLSX.utils.json_to_sheet(meta, { header: ["Gerado em"] });
  XLSX.utils.book_append_sheet(wb, wsMeta, "Metadados");

  const datahora = new Date().toISOString().slice(0, 16).replace("T", "_").replace(":", "-");
  XLSX.writeFile(wb, `relatorio_esocial_${datahora}.xlsx`);
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function Relatorio() {
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS);
  const [filtrosAtivos, setFiltrosAtivos] = useState<Filtros>(FILTROS_VAZIOS);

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
    formularios:   data?.total ?? 0,
    transmitidos:  resumo.filter(r => r["Status Transmissão"] === "sent").length,
    pendentes:     resumo.filter(r => r["Status Transmissão"] === "pending" || r["Status Transmissão"] === "Não transmitido").length,
    erros:         resumo.filter(r => r["Status Transmissão"] === "error").length,
  };

  return (
    <div className="p-6 space-y-6 max-w-full">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Relatório de Exportação</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Extraia formulários e escriturações em XLSX — por cliente, escritório e período
          </p>
        </div>
        <Button
          onClick={() => data && exportarXlsx(data, filtrosAtivos)}
          disabled={!data || data.total === 0 || isLoading}
          className="gap-2"
        >
          <FileSpreadsheet className="h-4 w-4" />
          Exportar XLSX
          {data && data.total > 0 && (
            <Badge variant="secondary" className="ml-1 text-xs">{data.total}</Badge>
          )}
        </Button>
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
            <div className="space-y-1.5">
              <Label className="text-xs">Cliente</Label>
              <Input
                placeholder="Nome do cliente"
                value={filtros.cliente}
                onChange={e => set("cliente")(e.target.value)}
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Escritório</Label>
              <Input
                placeholder="Nome do escritório"
                value={filtros.escritorio}
                onChange={e => set("escritorio")(e.target.value)}
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Data início</Label>
              <Input
                type="date"
                value={filtros.dataInicio}
                onChange={e => set("dataInicio")(e.target.value)}
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Data fim</Label>
              <Input
                type="date"
                value={filtros.dataFim}
                onChange={e => set("dataFim")(e.target.value)}
                className="h-8 text-sm"
              />
            </div>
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
            <div className="space-y-1.5">
              <Label className="text-xs">Status transmissão</Label>
              <Select value={filtros.status || "Todos"} onValueChange={v => set("status")(v === "Todos" ? "" : v)}>
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Todos">Todos</SelectItem>
                  <SelectItem value="pending">Pendente</SelectItem>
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
          { label: "Formulários", value: totais.formularios, icon: FileText, color: "text-blue-600" },
          { label: "Transmitidos", value: totais.transmitidos, icon: CheckCircle2, color: "text-emerald-600" },
          { label: "Pendentes / Não transm.", value: totais.pendentes, icon: Clock, color: "text-amber-600" },
          { label: "Erros", value: totais.erros, icon: AlertCircle, color: "text-red-600" },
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

      {/* Abas do XLSX */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Download className="h-4 w-4" />
            Conteúdo do arquivo XLSX
            <span className="text-xs font-normal text-muted-foreground">(5 abas)</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2 text-xs">
            {[
              { nome: "Resumo", desc: "1 linha por processo — form + transmissão lado a lado" },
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

      {/* Prévia da tabela */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-medium">
              Prévia — Resumo
              {data && (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {data.total} registro{data.total !== 1 ? "s" : ""}
                  {data.total > 20 ? " · exibindo 20 primeiros" : ""}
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
                    <TableHead>Evento</TableHead>
                    <TableHead>Comp. Ini.</TableHead>
                    <TableHead>Comp. Fim</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Protocolo</TableHead>
                    <TableHead>Data Form.</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <TableRow key={i}>
                        {Array.from({ length: 12 }).map((__, j) => (
                          <TableCell key={j}>
                            <div className="h-3.5 bg-muted animate-pulse rounded w-full" />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  ) : resumo.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={12} className="text-center text-sm text-muted-foreground py-8">
                        Nenhum registro encontrado com os filtros atuais.
                      </TableCell>
                    </TableRow>
                  ) : (
                    resumo.slice(0, 20).map((row, i) => (
                      <TableRow key={i} className="text-xs">
                        <TableCell className="text-muted-foreground">{row["ID Formulário"]}</TableCell>
                        <TableCell className="max-w-[120px] truncate" title={row["Cliente"]}>{row["Cliente"] || "—"}</TableCell>
                        <TableCell className="max-w-[120px] truncate" title={row["Escritório"]}>{row["Escritório"] || "—"}</TableCell>
                        <TableCell className="max-w-[140px] truncate" title={row["Trabalhador (Formulário)"]}>{row["Trabalhador (Formulário)"]}</TableCell>
                        <TableCell className="font-mono">{row["CPF (Formulário)"]}</TableCell>
                        <TableCell className="max-w-[100px] truncate" title={row["Nº Processo"]}>{row["Nº Processo"] || "—"}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">{row["Tipo Evento"] || "—"}</Badge>
                        </TableCell>
                        <TableCell>{row["Competência Inicial"] || "—"}</TableCell>
                        <TableCell>{row["Competência Final"] || "—"}</TableCell>
                        <TableCell><StatusBadge status={row["Status Transmissão"]} /></TableCell>
                        <TableCell className="font-mono text-[10px]">{row["Protocolo eSocial"] || "—"}</TableCell>
                        <TableCell>{row["Data Formulário"]}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
