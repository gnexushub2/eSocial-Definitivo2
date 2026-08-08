import { useState, useEffect } from "react";
import { useParams, Link, useLocation } from "wouter";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import StatusBadge from "@/components/StatusBadge";
import { useToast } from "@/hooks/use-toast";
import {
  useGetTransmission,
  getGetTransmissionQueryKey,
  useRetryTransmission,
  useConsultarTransmission,
  getListTransmissionsQueryKey,
  useListCertificates,
  getListCertificatesQueryKey,
  type TransmissionDetail,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, RotateCcw, Copy, Check, Download, FileJson, Search, RefreshCw, FileEdit, CircleCheck, CircleX } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function XmlBlock({ xml }: { xml: string }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(xml).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="relative rounded-md border border-border bg-muted/30 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-muted/50">
        <span className="text-xs font-mono text-muted-foreground">XML</span>
        <Button variant="ghost" size="sm" className="h-7 gap-1.5" onClick={handleCopy}>
          {copied ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3" />}
          <span className="text-xs">{copied ? "Copiado" : "Copiar"}</span>
        </Button>
      </div>
      <pre className="xml-viewer p-4 overflow-x-auto text-foreground/80 max-h-96 overflow-y-auto">{xml}</pre>
    </div>
  );
}

function consultaStatusBadge(status: string | null | undefined) {
  if (!status) return null;
  const map: Record<string, { label: string; className: string }> = {
    processado: { label: "Escrituração confirmada", className: "bg-green-100 text-green-800 border-green-200" },
    pendente: { label: "Pendente/Aguardando", className: "bg-yellow-100 text-yellow-800 border-yellow-200" },
    rejeitado: { label: "Rejeitado", className: "bg-red-100 text-red-800 border-red-200" },
    erro: { label: "Erro na Consulta", className: "bg-red-100 text-red-800 border-red-200" },
  };
  const cfg = map[status] ?? { label: status, className: "bg-muted text-muted-foreground" };
  return (
    <Badge variant="outline" className={`text-xs ${cfg.className}`}>
      {cfg.label}
    </Badge>
  );
}

export default function TransmissaoDetail() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const { toast } = useToast();
  const qc = useQueryClient();
  const [, navigate] = useLocation();

  // ── Retificar dialog state ────────────────────────────────────────────────
  const [retifOpen, setRetifOpen] = useState(false);
  const [retifNrRecS2500, setRetifNrRecS2500] = useState("");
  const [retifNrRecS2501, setRetifNrRecS2501] = useState("");
  const [retifCertId, setRetifCertId] = useState<string>("");
  const [retifLoading, setRetifLoading] = useState(false);

  const { data: certs = [] } = useListCertificates({ query: { queryKey: getListCertificatesQueryKey() } });

  const { data: tx, isLoading } = useGetTransmission<TransmissionDetail>(id, {
    query: { enabled: !!id, queryKey: getGetTransmissionQueryKey(id) },
  });

  const retry = useRetryTransmission({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getGetTransmissionQueryKey(id) });
        qc.invalidateQueries({ queryKey: getListTransmissionsQueryKey() });
        toast({ title: "Retransmissão iniciada" });
      },
      onError: () => toast({ title: "Erro ao retransmitir", variant: "destructive" }),
    },
  });

  const consultar = useConsultarTransmission({
    mutation: {
      onSuccess: (data) => {
        qc.invalidateQueries({ queryKey: getGetTransmissionQueryKey(id) });
        qc.invalidateQueries({ queryKey: getListTransmissionsQueryKey() });
        const label =
          data.consultaStatus === "processado"
            ? "Escrituração confirmada pelo eSocial"
            : data.consultaStatus === "pendente"
            ? "Lote ainda aguardando processamento"
            : data.consultaStatus === "rejeitado"
            ? "Evento rejeitado pelo eSocial; nenhuma escrituração foi confirmada"
            : "Consulta concluída";
        toast({ title: label });
      },
      onError: (err) =>
        toast({
          title: "Erro ao consultar webservice eSocial",
          description: String(err),
          variant: "destructive",
        }),
    },
  });

  async function handleRetificar() {
    if (!tx) return;
    const hasS2500 = tx.eventType === "S2500" || tx.eventType === "S2500_S2501";
    const hasS2501 = tx.eventType === "S2501" || tx.eventType === "S2500_S2501";

    if (hasS2500 && !retifNrRecS2500.trim()) {
      toast({ title: "Informe o nrRec do evento S-2500", variant: "destructive" });
      return;
    }
    if (hasS2501 && !retifNrRecS2501.trim()) {
      toast({ title: "Informe o nrRec do evento S-2501", variant: "destructive" });
      return;
    }

    setRetifLoading(true);
    try {
       const body: Record<string, unknown> = { productionConfirmed: true };
      if (retifNrRecS2500.trim()) body.nrRecS2500 = retifNrRecS2500.trim();
      if (retifNrRecS2501.trim()) body.nrRecS2501 = retifNrRecS2501.trim();
      if (retifCertId) body.certificateId = Number(retifCertId);

      const res = await fetch(`${BASE}/api/transmissions/${tx.id}/retificar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(err.error ?? "Erro desconhecido");
      }

      const newTx = await res.json();
      qc.invalidateQueries({ queryKey: getListTransmissionsQueryKey() });
      toast({ title: `Retificação criada — Transmissão #${newTx.id}` });
      setRetifOpen(false);
      navigate(`/transmissoes/${newTx.id}`);
    } catch (err) {
      toast({ title: "Erro ao retificar", description: String(err), variant: "destructive" });
    } finally {
      setRetifLoading(false);
    }
  }

  if (isLoading) {
    return (
      <AppLayout title="Detalhe da Transmissão">
        <div className="text-sm text-muted-foreground">Carregando...</div>
      </AppLayout>
    );
  }

  if (!tx) {
    return (
      <AppLayout title="Transmissão não encontrada">
        <p className="text-sm text-muted-foreground">Transmissão #{id} não encontrada.</p>
      </AppLayout>
    );
  }

  const motivoLabels: Record<string, string> = {
    "01": "Pedido demissão",
    "02": "Rescisão sem justa causa",
    "03": "Rescisão por justa causa",
    "04": "Término de contrato",
    "05": "Transferência",
    "99": "Outros",
  };

  function downloadXml(xml: string, filename: string) {
    const blob = new Blob([xml], { type: "application/xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportJson() {
    if (!tx) return;
    const data = {
      id: tx.id,
      status: tx.status,
      eventType: tx.eventType,
      ambiente: tx.ambiente,
      cnpjEmpregador: tx.cnpjEmpregador,
      protocoloEsocial: tx.protocoloEsocial,
      consultaStatus: tx.consultaStatus,
      consultaAt: tx.consultaAt,
      createdAt: tx.createdAt,
      sentAt: tx.sentAt,
      processoEmissao: {
        s2500: tx.procEmiS2500
          ? { codigo: tx.procEmiS2500, versao: tx.verProcS2500 }
          : null,
        s2501: tx.procEmiS2501
          ? { codigo: tx.procEmiS2501, versao: tx.verProcS2501 }
          : null,
      },
      employees: tx.employees,
      xmlS2500: tx.xmlS2500 ? "(see download)" : null,
      xmlS2501: tx.xmlS2501 ? "(see download)" : null,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `transmissao-${tx.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const canConsultar = !!tx.protocoloEsocial;
  // Retificar disponível para transmissões enviadas/processadas E também com erro
  // (erro pode ser de envio, mas o eSocial pode já ter aceito uma versão anterior)
  const canRetificar =
    tx.status === "sent" ||
    tx.status === "xml_generated" ||
    tx.status === "error" ||
    tx.consultaStatus === "processado";
  const hasAssinado = Boolean(tx.xmlAssinadoS2500 || tx.xmlAssinadoS2501);
  const hasS2500 = tx.eventType === "S2500" || tx.eventType === "S2500_S2501";
  const hasS2501 = tx.eventType === "S2501" || tx.eventType === "S2500_S2501";

  return (
    <>
    {/* ── Dialog de Retificação ─────────────────────────────────────────────── */}
    <Dialog open={retifOpen} onOpenChange={setRetifOpen}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileEdit className="h-4 w-4 text-primary" />
            Retificar Transmissão #{tx.id}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <p className="text-sm text-muted-foreground">
            A retificação envia um novo evento com <code className="text-xs bg-muted px-1 rounded">indRetif=2</code> ao
            eSocial corrigindo o evento original. Informe o <strong>nrRec</strong> retornado pelo eSocial quando o
            evento original foi processado (disponível na resposta da consulta do webservice).
          </p>

          {hasS2500 && (
            <div className="space-y-1.5">
              <Label htmlFor="nrRecS2500">nrRec — S-2500 <span className="text-destructive">*</span></Label>
              <Input
                id="nrRecS2500"
                placeholder="Ex: 1.8.20250101000000000000100000000"
                value={retifNrRecS2500}
                onChange={(e) => setRetifNrRecS2500(e.target.value)}
                className="font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">Número de recibo do evento S-2500 aceito pelo eSocial.</p>
            </div>
          )}

          {hasS2501 && (
            <div className="space-y-1.5">
              <Label htmlFor="nrRecS2501">nrRec — S-2501 <span className="text-destructive">*</span></Label>
              <Input
                id="nrRecS2501"
                placeholder="Ex: 2.8.20250101000000000000100000001"
                value={retifNrRecS2501}
                onChange={(e) => setRetifNrRecS2501(e.target.value)}
                className="font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">Número de recibo do evento S-2501 aceito pelo eSocial.</p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Certificado Digital</Label>
            <Select value={retifCertId} onValueChange={setRetifCertId}>
              <SelectTrigger>
                <SelectValue placeholder={certs.length === 0 ? "Nenhum certificado cadastrado" : "Selecionar certificado…"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="original">Usar o mesmo da transmissão original</SelectItem>
                {certs.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name} — CPF {c.cpf}
                    {c.validUntil ? ` (válido até ${c.validUntil})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Se não selecionar, usa o certificado da transmissão original.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setRetifOpen(false)} disabled={retifLoading}>
              Cancelar
            </Button>
            <Button onClick={handleRetificar} disabled={retifLoading}>
              {retifLoading ? <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <FileEdit className="h-3.5 w-3.5 mr-1.5" />}
              Gerar Retificação
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    <AppLayout
      title={`Transmissão #${tx.id}`}
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          {tx.xmlS2500 && (
            <Button variant="outline" size="sm" onClick={() => downloadXml(tx.xmlS2500!, `s2500-${tx.id}.xml`)}>
              <Download className="h-3.5 w-3.5 mr-1.5" />S-2500
            </Button>
          )}
          {tx.xmlAssinadoS2500 && (
            <Button variant="outline" size="sm" onClick={() => downloadXml(tx.xmlAssinadoS2500!, `s2500-${tx.id}-assinado.xml`)}>
              <Download className="h-3.5 w-3.5 mr-1.5" />S-2500 assinado
            </Button>
          )}
          {tx.xmlS2501 && (
            <Button variant="outline" size="sm" onClick={() => downloadXml(tx.xmlS2501!, `s2501-${tx.id}.xml`)}>
              <Download className="h-3.5 w-3.5 mr-1.5" />S-2501
            </Button>
          )}
          {tx.xmlAssinadoS2501 && (
            <Button variant="outline" size="sm" onClick={() => downloadXml(tx.xmlAssinadoS2501!, `s2501-${tx.id}-assinado.xml`)}>
              <Download className="h-3.5 w-3.5 mr-1.5" />S-2501 assinado
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={exportJson}>
            <FileJson className="h-3.5 w-3.5 mr-1.5" />JSON
          </Button>
          {canConsultar && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => consultar.mutate({ id: tx.id })}
              disabled={consultar.isPending}
            >
              {consultar.isPending ? (
                <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5 mr-1.5" />
              )}
              Consultar Protocolo
            </Button>
          )}
          {(tx.status === "error" || tx.status === "xml_generated") && (
            <Button
              variant="outline"
              size="sm"
               onClick={() => retry.mutate({ id: tx.id, data: { productionConfirmed: true } })}
              disabled={retry.isPending}
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              {tx.status === "xml_generated" ? "Tentar enviar novamente" : "Retransmitir"}
            </Button>
          )}
          {canRetificar && (
            <Button
              size="sm"
              className="bg-blue-600 hover:bg-blue-700 text-white"
              onClick={() => {
                setRetifNrRecS2500("");
                setRetifNrRecS2501("");
                setRetifCertId("original");
                setRetifOpen(true);
              }}
            >
              <FileEdit className="h-3.5 w-3.5 mr-1.5" />
              Retificar
            </Button>
          )}
          <Button variant="ghost" size="sm" asChild>
            <Link href="/transmissoes">
              <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
              Voltar
            </Link>
          </Button>
        </div>
      }
    >
      <div className="space-y-6 max-w-5xl">
        {tx.status === "xml_generated" && (
          <Card className="border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/20">
            <CardContent className="pt-4">
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                XML assinado salvo — envio pendente
              </p>
              <p className="mt-1 text-sm text-amber-800/90 dark:text-amber-300">
                 O webservice eSocial não pôde ser acessado. Os botões “assinado”
                 acima baixam os XMLs prontos para transmissão em produção.
              </p>
            </CardContent>
          </Card>
        )}
        {/* Status cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "Status", value: <StatusBadge status={tx.status} /> },
            {
              label: "Evento",
              value: (
                <span className="text-sm font-medium bg-primary/10 text-primary px-2 py-0.5 rounded">
                  {tx.eventType}
                </span>
              ),
            },
            { label: "Ambiente", value: <span className="text-sm font-medium text-destructive">Produção — dados reais</span> },
            { label: "Funcionários", value: <span className="text-sm font-semibold">{tx.employeeCount}</span> },
          ].map(({ label, value }) => (
            <Card key={label} className="border-border">
              <CardContent className="pt-4 pb-3">
                <p className="text-xs text-muted-foreground mb-1">{label}</p>
                {value}
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Details card */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="border-border">
            <CardContent className="pt-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">CNPJ Empregador</span>
                <span className="font-mono">{tx.cnpjEmpregador}</span>
              </div>
              {tx.protocoloEsocial && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Protocolo eSocial</span>
                  <span className="font-mono text-xs">{tx.protocoloEsocial}</span>
                </div>
              )}
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Criado em</span>
                <span>{new Date(tx.createdAt).toLocaleString("pt-BR")}</span>
              </div>
              {tx.sentAt && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Lote recebido em</span>
                  <span>{new Date(tx.sentAt).toLocaleString("pt-BR")}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {(tx.procEmiS2500 || tx.procEmiS2501) && (
            <Card className="border-border">
              <CardContent className="pt-4 space-y-3">
                <div>
                  <p className="text-sm font-semibold">Processo de emissão</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Identificação do aplicativo informado em cada evento eSocial.
                  </p>
                </div>
                <div className="space-y-2 text-sm">
                  {tx.procEmiS2500 && (
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-muted-foreground">S-2500</span>
                      <span className="text-right">
                        {tx.procEmiS2500 === "1"
                          ? "Aplicativo do empregador"
                          : tx.procEmiS2500 === "2"
                          ? "Aplicativo governamental"
                          : `Código ${tx.procEmiS2500}`}
                        {tx.verProcS2500 ? (
                          <span className="block text-xs text-muted-foreground">
                            Versão {tx.verProcS2500}
                          </span>
                        ) : null}
                      </span>
                    </div>
                  )}
                  {tx.procEmiS2501 && (
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-muted-foreground">S-2501</span>
                      <span className="text-right">
                        {tx.procEmiS2501 === "1"
                          ? "Aplicativo do empregador"
                          : tx.procEmiS2501 === "2"
                          ? "Aplicativo governamental"
                          : `Código ${tx.procEmiS2501}`}
                        {tx.verProcS2501 ? (
                          <span className="block text-xs text-muted-foreground">
                            Versão {tx.verProcS2501}
                          </span>
                        ) : null}
                      </span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

              {tx.errorMessage && (
            <Card className="border-destructive/30 bg-destructive/5">
              <CardContent className="pt-4">
                <p className="text-xs font-medium text-destructive mb-2 flex items-center gap-1.5">
                  Motivo do Erro ou Pendência
                </p>
                <div className="space-y-3">
                  {tx.errorMessage.split(/\n\n+/).map((block, bi) => {
                    // Bloco de validação estruturado: começa com "❌" ou lista numerada
                    const lines = block.split("\n");
                    return (
                      <div key={bi} className="rounded-md border border-destructive/20 bg-background/60 p-3">
                        {lines.map((line, li) => {
                          if (line.startsWith("❌")) {
                            return (
                              <p key={li} className="text-xs font-semibold text-destructive mb-2">
                                {line.replace("❌ ", "")}
                              </p>
                            );
                          }
                          if (/^\d+\. \[/.test(line)) {
                            // campo header: "1. [Campo]"
                            return (
                              <p key={li} className="text-xs font-medium text-foreground mt-2">
                                {line}
                              </p>
                            );
                          }
                          if (line.trimStart().startsWith("Problema:")) {
                            return (
                              <p key={li} className="text-xs text-destructive/80 ml-3">
                                {line.trim()}
                              </p>
                            );
                          }
                          if (line.trimStart().startsWith("Como corrigir:")) {
                            return (
                              <p key={li} className="text-xs text-blue-700 dark:text-blue-400 ml-3 font-medium">
                                💡 {line.trim()}
                              </p>
                            );
                          }
                          if (line.startsWith("Como corrigir:") || line.includes("Como corrigir:")) {
                            const [, ...rest] = line.split("Como corrigir:");
                            return (
                              <p key={li} className="text-xs text-blue-700 dark:text-blue-400 ml-3 font-medium">
                                💡 Como corrigir: {rest.join("Como corrigir:").trim()}
                              </p>
                            );
                          }
                          if (!line.trim()) return null;
                          return (
                            <p key={li} className="text-xs text-muted-foreground ml-3">
                              {line}
                            </p>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {tx.consultaStatus ? (
          <Card className="border-border">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold">Resultado da Consulta eSocial</CardTitle>
                {consultaStatusBadge(tx.consultaStatus)}
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {tx.consultaAt ? (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Consultado em</span>
                  <span>{new Date(tx.consultaAt).toLocaleString("pt-BR")}</span>
                </div>
              ) : null}
              {tx.consultaEventos && tx.consultaEventos.length > 0 ? (
                <div className="space-y-3 pt-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Resultado por evento
                  </div>
                  {tx.consultaEventos.map((evento, index) => {
                    const aprovado = evento.cdResposta === "201";
                    return (
                      <div
                        key={`${evento.id ?? "evento"}-${index}`}
                        className={`rounded-md border p-3 ${
                          aprovado
                            ? "border-green-200 bg-green-50/60 dark:border-green-900 dark:bg-green-950/20"
                            : "border-destructive/25 bg-destructive/5"
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {aprovado ? (
                            <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
                          ) : (
                            <CircleX className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                          )}
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
                              <span>Evento {index + 1}</span>
                              <span className={aprovado ? "text-green-700 dark:text-green-400" : "text-destructive"}>
                                cdResposta {evento.cdResposta ?? "não informado"}
                              </span>
                            </div>
                            {evento.id ? (
                              <p className="break-all font-mono text-[11px] text-muted-foreground">{evento.id}</p>
                            ) : null}
                            {evento.descricao ? (
                              <p className="text-xs text-foreground/80">{evento.descricao}</p>
                            ) : null}
                            {evento.ocorrencias.length > 0 ? (
                              <div className="space-y-1.5 pt-1">
                                {evento.ocorrencias.map((ocorrencia, ocorrenciaIndex) => (
                                  <div
                                    key={`${ocorrencia.codigo ?? "ocorrencia"}-${ocorrenciaIndex}`}
                                    className="rounded border border-destructive/15 bg-background/70 px-2.5 py-2 text-xs"
                                  >
                                    <div className="font-semibold text-destructive">
                                      {ocorrencia.codigo ? `Ocorrência ${ocorrencia.codigo}` : "Ocorrência"}
                                      {ocorrencia.tipo ? ` · ${ocorrencia.tipo}` : ""}
                                    </div>
                                    <div className="mt-0.5 text-foreground/80">{ocorrencia.descricao}</div>
                                  </div>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
              {tx.consultaResponse ? (
                <details className="mt-2">
                  <summary className="text-xs text-muted-foreground cursor-pointer select-none hover:text-foreground transition-colors">
                    Ver resposta bruta do webservice
                  </summary>
                  <pre className="mt-2 text-xs bg-muted/40 p-3 rounded border border-border overflow-x-auto max-h-64 overflow-y-auto">
                    {tx.consultaResponse}
                  </pre>
                </details>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        {/* Employees table */}
        {tx.employees && tx.employees.length > 0 && (
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Funcionários desta Transmissão</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    {["Nome", "CPF", "Matrícula", "Data Desligamento", "Motivo", "Salário"].map((h) => (
                      <th key={h} className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {tx.employees.map((emp) => (
                    <tr key={emp.id}>
                      <td className="px-4 py-2.5 font-medium">{emp.nome}</td>
                      <td className="px-4 py-2.5 font-mono text-xs">{emp.cpf}</td>
                      <td className="px-4 py-2.5 font-mono text-xs">{emp.matricula}</td>
                      <td className="px-4 py-2.5 text-xs">{emp.dataDesligamento}</td>
                      <td className="px-4 py-2.5 text-xs">
                        {motivoLabels[emp.motivoDesligamento] ?? emp.motivoDesligamento}
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        R$ {Number(emp.salario).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}

        {/* XML tabs */}
        {(tx.xmlS2500 || tx.xmlS2501 || hasAssinado) && (
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">XMLs Gerados</CardTitle>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue={tx.xmlS2500 ? "s2500" : tx.xmlS2501 ? "s2501" : "s2500-assinado"}>
                <TabsList className="mb-4 flex-wrap h-auto gap-1">
                  {tx.xmlS2500 && <TabsTrigger value="s2500">S-2500 (Bruto)</TabsTrigger>}
                  {tx.xmlS2501 && <TabsTrigger value="s2501">S-2501 (Bruto)</TabsTrigger>}
                  {tx.xmlAssinadoS2500 ? <TabsTrigger value="s2500-assinado">S-2500 (Assinado)</TabsTrigger> : null}
                  {tx.xmlAssinadoS2501 ? <TabsTrigger value="s2501-assinado">S-2501 (Assinado)</TabsTrigger> : null}
                </TabsList>
                {tx.xmlS2500 && (
                  <TabsContent value="s2500">
                    <XmlBlock xml={tx.xmlS2500} />
                  </TabsContent>
                )}
                {tx.xmlS2501 && (
                  <TabsContent value="s2501">
                    <XmlBlock xml={tx.xmlS2501} />
                  </TabsContent>
                )}
                {tx.xmlAssinadoS2500 ? (
                  <TabsContent value="s2500-assinado">
                    <XmlBlock xml={tx.xmlAssinadoS2500} />
                  </TabsContent>
                ) : null}
                {tx.xmlAssinadoS2501 ? (
                  <TabsContent value="s2501-assinado">
                    <XmlBlock xml={tx.xmlAssinadoS2501} />
                  </TabsContent>
                ) : null}
              </Tabs>
            </CardContent>
          </Card>
        )}
      </div>
    </AppLayout>
    </>
  );
}
