import { useState } from "react";
import { Link, useLocation } from "wouter";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import StatusBadge from "@/components/StatusBadge";
import { useToast } from "@/hooks/use-toast";
import {
  useListTransmissions,
  getListTransmissionsQueryKey,
  useListCertificates,
  getListCertificatesQueryKey,
  type Transmission,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Send, ArrowRight, Plus, FileEdit, RotateCcw, RefreshCw,
  Clock, User, CalendarCheck, Timer,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/** Formata a duração entre duas datas ISO em texto legível */
function formatDuration(startIso: string, endIso: string | null | undefined): string {
  if (!endIso) return "—";
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  if (ms < 0) return "—";
  const totalMin = Math.round(ms / 60000);
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h < 24) return m > 0 ? `${h}h ${m}min` : `${h}h`;
  const d = Math.floor(h / 24);
  const hr = h % 24;
  return hr > 0 ? `${d}d ${hr}h` : `${d}d`;
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

/** Cor de fundo da célula de duração baseada no tempo */
function durationColor(startIso: string, endIso: string | null | undefined): string {
  if (!endIso) return "";
  const h = (new Date(endIso).getTime() - new Date(startIso).getTime()) / 3600000;
  if (h <= 1) return "text-emerald-600 dark:text-emerald-400";
  if (h <= 8) return "text-yellow-600 dark:text-yellow-400";
  return "text-rose-600 dark:text-rose-400";
}

export default function Transmissoes() {
  const { data: transmissions, isLoading } = useListTransmissions({
    query: { queryKey: getListTransmissionsQueryKey() },
  });
  const qc = useQueryClient();
  const { toast } = useToast();
  const [, navigate] = useLocation();

  // ── Retificar dialog ──────────────────────────────────────────────────────
  const [retifTx, setRetifTx] = useState<Transmission | null>(null);
  const [retifNrRecS2500, setRetifNrRecS2500] = useState("");
  const [retifNrRecS2501, setRetifNrRecS2501] = useState("");
  const [retifCertId, setRetifCertId] = useState("original");
  const [retifLoading, setRetifLoading] = useState(false);
  const { data: certs = [] } = useListCertificates({ query: { queryKey: getListCertificatesQueryKey() } });

  // ── Retransmitir ──────────────────────────────────────────────────────────
  const [retryingId, setRetryingId] = useState<number | null>(null);

  function openRetifDialog(tx: Transmission) {
    setRetifTx(tx);
    setRetifNrRecS2500("");
    setRetifNrRecS2501("");
    setRetifCertId("original");
  }

  async function handleRetificar() {
    if (!retifTx) return;
    const hasS2500 = retifTx.eventType === "S2500" || retifTx.eventType === "S2500_S2501";
    const hasS2501 = retifTx.eventType === "S2501" || retifTx.eventType === "S2500_S2501";

    if (hasS2500 && !retifNrRecS2500.trim()) {
      toast({ title: "Informe o nrRec do evento S-2500", variant: "destructive" }); return;
    }
    if (hasS2501 && !retifNrRecS2501.trim()) {
      toast({ title: "Informe o nrRec do evento S-2501", variant: "destructive" }); return;
    }

    setRetifLoading(true);
    try {
      const body: Record<string, unknown> = {};
      if (retifNrRecS2500.trim()) body.nrRecS2500 = retifNrRecS2500.trim();
      if (retifNrRecS2501.trim()) body.nrRecS2501 = retifNrRecS2501.trim();
      if (retifCertId && retifCertId !== "original") body.certificateId = Number(retifCertId);

      const res = await fetch(`${BASE}/api/transmissions/${retifTx.id}/retificar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(err.error ?? "Erro desconhecido");
      }

      const newTx = await res.json();
      qc.invalidateQueries({ queryKey: getListTransmissionsQueryKey() });
      toast({ title: `Retificação criada — Transmissão #${newTx.id}` });
      setRetifTx(null);
      navigate(`/transmissoes/${newTx.id}`);
    } catch (err) {
      toast({ title: "Erro ao retificar", description: String(err), variant: "destructive" });
    } finally {
      setRetifLoading(false);
    }
  }

  async function handleRetransmitir(txId: number) {
    setRetryingId(txId);
    try {
      const res = await fetch(`${BASE}/api/transmissions/${txId}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
      if (!res.ok) throw new Error("Erro ao retransmitir");
      qc.invalidateQueries({ queryKey: getListTransmissionsQueryKey() });
      toast({ title: "Retransmissão iniciada" });
    } catch {
      toast({ title: "Erro ao retransmitir", variant: "destructive" });
    } finally {
      setRetryingId(null);
    }
  }

  const dialogHasS2500 = retifTx?.eventType === "S2500" || retifTx?.eventType === "S2500_S2501";
  const dialogHasS2501 = retifTx?.eventType === "S2501" || retifTx?.eventType === "S2500_S2501";

  const sorted = transmissions ? [...transmissions].reverse() : [];

  // Estatísticas para o cronograma
  const finalizados = sorted.filter((t) => t.sentAt);
  const avgMs = finalizados.length
    ? finalizados.reduce((acc, t) => acc + (new Date(t.sentAt!).getTime() - new Date(t.createdAt).getTime()), 0) / finalizados.length
    : 0;
  const avgMin = Math.round(avgMs / 60000);

  return (
    <>
      {/* ── Dialog de Retificação ──────────────────────────────────────────── */}
      <Dialog open={!!retifTx} onOpenChange={(open) => { if (!open && !retifLoading) setRetifTx(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileEdit className="h-4 w-4 text-primary" />
              Retificar Transmissão #{retifTx?.id}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">
              A retificação envia um novo evento com{" "}
              <code className="text-xs bg-muted px-1 rounded">indRetif=2</code> ao eSocial,
              corrigindo o evento original. Informe o <strong>nrRec</strong> retornado pelo
              eSocial quando o evento original foi aceito (disponível na resposta da consulta
              do webservice ou no protocolo de envio).
            </p>

            {dialogHasS2500 && (
              <div className="space-y-1.5">
                <Label htmlFor="dlg-nrRecS2500">
                  nrRec — S-2500 <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="dlg-nrRecS2500"
                  placeholder="Ex: 1.8.20250101000000000000100000000"
                  value={retifNrRecS2500}
                  onChange={(e) => setRetifNrRecS2500(e.target.value)}
                  className="font-mono text-xs"
                />
                <p className="text-xs text-muted-foreground">
                  Número de recibo do evento S-2500 aceito pelo eSocial.
                </p>
              </div>
            )}

            {dialogHasS2501 && (
              <div className="space-y-1.5">
                <Label htmlFor="dlg-nrRecS2501">
                  nrRec — S-2501 <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="dlg-nrRecS2501"
                  placeholder="Ex: 2.8.20250101000000000000100000001"
                  value={retifNrRecS2501}
                  onChange={(e) => setRetifNrRecS2501(e.target.value)}
                  className="font-mono text-xs"
                />
                <p className="text-xs text-muted-foreground">
                  Número de recibo do evento S-2501 aceito pelo eSocial.
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Certificado Digital</Label>
              <Select value={retifCertId} onValueChange={setRetifCertId}>
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      certs.length === 0
                        ? "Nenhum certificado cadastrado"
                        : "Selecionar certificado…"
                    }
                  />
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
              <Button
                variant="outline"
                onClick={() => setRetifTx(null)}
                disabled={retifLoading}
              >
                Cancelar
              </Button>
              <Button onClick={handleRetificar} disabled={retifLoading}>
                {retifLoading ? (
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <FileEdit className="h-3.5 w-3.5 mr-1.5" />
                )}
                Gerar Retificação
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Page ────────────────────────────────────────────────────────────── */}
      <AppLayout
        title="Transmissões"
        actions={
          <Button asChild>
            <Link href="/nova-transmissao">
              <Plus className="h-4 w-4 mr-2" />
              Nova Transmissão
            </Link>
          </Button>
        }
      >
        {isLoading ? (
          <div className="text-sm text-muted-foreground">Carregando...</div>
        ) : !transmissions || transmissions.length === 0 ? (
          <Card className="border-dashed border-2 border-border">
            <CardContent className="flex flex-col items-center justify-center py-16 gap-3">
              <Send className="h-10 w-10 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">Nenhuma transmissão realizada</p>
              <Button asChild size="sm" variant="outline">
                <Link href="/nova-transmissao">Criar primeira transmissão</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Tabs defaultValue="lista">
            <TabsList className="mb-4">
              <TabsTrigger value="lista" data-testid="tab-lista">Lista</TabsTrigger>
              <TabsTrigger value="cronograma" data-testid="tab-cronograma">
                <Clock className="h-3.5 w-3.5 mr-1.5" />
                Cronograma
              </TabsTrigger>
            </TabsList>

            {/* ── Aba Lista ──────────────────────────────────────────────────── */}
            <TabsContent value="lista">
              <Card className="border-border overflow-hidden">
                <table className="w-full text-sm" data-testid="table-transmissions">
                  <thead>
                    <tr className="border-b border-border bg-muted/30">
                      {[
                        "ID", "CNPJ Empregador", "Evento", "Ambiente",
                        "Status", "Funcionários", "Protocolo", "Data", "",
                      ].map((h) => (
                        <th
                          key={h}
                          className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {sorted.map((tx) => {
                      const statusToDisplay = tx.consultaStatus ?? tx.status;
                      const canRetificar =
                        tx.status === "sent" ||
                        tx.status === "xml_generated" ||
                        tx.consultaStatus === "processado";
                      const canRetransmitir = tx.status === "error";
                      const isRetrying = retryingId === tx.id;

                      return (
                        <tr
                          key={tx.id}
                          className="hover:bg-muted/20 transition-colors"
                          data-testid={`row-transmission-${tx.id}`}
                        >
                          <td className="px-6 py-3 font-mono text-xs text-muted-foreground">
                            #{tx.id}
                          </td>
                          <td className="px-6 py-3 font-mono text-xs">{tx.cnpjEmpregador}</td>
                          <td className="px-6 py-3">
                            <span className="text-xs font-medium bg-primary/10 text-primary px-2 py-0.5 rounded">
                              {tx.eventType}
                            </span>
                          </td>
                          <td className="px-6 py-3 text-xs capitalize text-muted-foreground">
                            {tx.ambiente}
                          </td>
                          <td className="px-6 py-3">
                            <StatusBadge status={statusToDisplay} />
                          </td>
                          <td className="px-6 py-3 text-muted-foreground text-center">
                            {tx.employeeCount}
                          </td>
                          <td className="px-6 py-3 font-mono text-xs text-muted-foreground">
                            {tx.protocoloEsocial ?? "—"}
                          </td>
                          <td className="px-6 py-3 text-xs text-muted-foreground">
                            {new Date(tx.createdAt).toLocaleDateString("pt-BR")}
                          </td>
                          <td className="px-6 py-3">
                            <div className="flex items-center gap-1.5 justify-end">
                              {canRetransmitir && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 text-xs px-2.5"
                                  onClick={() => handleRetransmitir(tx.id)}
                                  disabled={isRetrying}
                                >
                                  {isRetrying ? (
                                    <RefreshCw className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <>
                                      <RotateCcw className="h-3 w-3 mr-1" />
                                      Retransmitir
                                    </>
                                  )}
                                </Button>
                              )}
                              {canRetificar && (
                                <Button
                                  size="sm"
                                  className="h-7 text-xs px-2.5 bg-blue-600 hover:bg-blue-700 text-white"
                                  onClick={() => openRetifDialog(tx)}
                                >
                                  <FileEdit className="h-3 w-3 mr-1" />
                                  Retificar
                                </Button>
                              )}
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0" asChild>
                                <Link href={`/transmissoes/${tx.id}`}>
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </Link>
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Card>
            </TabsContent>

            {/* ── Aba Cronograma ─────────────────────────────────────────────── */}
            <TabsContent value="cronograma">
              {/* Cards de resumo */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                <Card>
                  <CardContent className="py-4 px-5">
                    <p className="text-xs text-muted-foreground mb-1">Total de casos</p>
                    <p className="text-2xl font-semibold" data-testid="crono-total">{sorted.length}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="py-4 px-5">
                    <p className="text-xs text-muted-foreground mb-1">Finalizados</p>
                    <p className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400" data-testid="crono-finalizados">
                      {finalizados.length}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="py-4 px-5">
                    <p className="text-xs text-muted-foreground mb-1">Em andamento</p>
                    <p className="text-2xl font-semibold text-yellow-600 dark:text-yellow-400" data-testid="crono-andamento">
                      {sorted.filter((t) => !t.sentAt && t.status !== "error").length}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="py-4 px-5">
                    <p className="text-xs text-muted-foreground mb-1">Tempo médio</p>
                    <p className="text-2xl font-semibold" data-testid="crono-media">
                      {finalizados.length === 0
                        ? "—"
                        : avgMin < 60
                        ? `${avgMin}min`
                        : `${Math.round(avgMin / 60)}h`}
                    </p>
                  </CardContent>
                </Card>
              </div>

              <Card className="border-border overflow-hidden">
                <table className="w-full text-sm" data-testid="table-cronograma">
                  <thead>
                    <tr className="border-b border-border bg-muted/30">
                      <th className="px-5 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">ID</th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        <div className="flex items-center gap-1.5">
                          <CalendarCheck className="h-3.5 w-3.5" />
                          Início da Escrituração
                        </div>
                      </th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        <div className="flex items-center gap-1.5">
                          <Send className="h-3.5 w-3.5" />
                          Finalização / Envio
                        </div>
                      </th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        <div className="flex items-center gap-1.5">
                          <Timer className="h-3.5 w-3.5" />
                          Duração
                        </div>
                      </th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        <div className="flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5" />
                          Usuário
                        </div>
                      </th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Evento</th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Status</th>
                      <th className="px-5 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {sorted.map((tx) => {
                      const dur = formatDuration(tx.createdAt, tx.sentAt);
                      const durColor = durationColor(tx.createdAt, tx.sentAt);
                      return (
                        <tr
                          key={tx.id}
                          className="hover:bg-muted/20 transition-colors"
                          data-testid={`crono-row-${tx.id}`}
                        >
                          <td className="px-5 py-3 font-mono text-xs text-muted-foreground">
                            #{tx.id}
                          </td>
                          <td className="px-5 py-3 text-xs text-muted-foreground whitespace-nowrap">
                            {fmtDate(tx.createdAt)}
                          </td>
                          <td className="px-5 py-3 text-xs text-muted-foreground whitespace-nowrap">
                            {tx.sentAt ? (
                              <span className="text-foreground">{fmtDate(tx.sentAt)}</span>
                            ) : (
                              <span className="italic text-muted-foreground/60">Pendente</span>
                            )}
                          </td>
                          <td className={`px-5 py-3 text-xs font-semibold whitespace-nowrap ${durColor}`}
                            data-testid={`crono-dur-${tx.id}`}>
                            {dur}
                          </td>
                          <td className="px-5 py-3 text-xs">
                            {tx.finalizedBy ? (
                              <span className="flex items-center gap-1.5">
                                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 text-primary text-[10px] font-bold uppercase shrink-0">
                                  {tx.finalizedBy.charAt(0)}
                                </span>
                                <span data-testid={`crono-user-${tx.id}`}>{tx.finalizedBy}</span>
                              </span>
                            ) : (
                              <span className="text-muted-foreground/50">—</span>
                            )}
                          </td>
                          <td className="px-5 py-3">
                            <span className="text-xs font-medium bg-primary/10 text-primary px-2 py-0.5 rounded">
                              {tx.eventType}
                            </span>
                          </td>
                          <td className="px-5 py-3">
                            <StatusBadge status={tx.consultaStatus ?? tx.status} />
                          </td>
                          <td className="px-5 py-3">
                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" asChild>
                              <Link href={`/transmissoes/${tx.id}`}>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Card>

              {/* Legenda de cores */}
              <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
                <span className="font-medium">Duração:</span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Até 1h
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-yellow-500" />
                  1h – 8h
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  Mais de 8h
                </span>
              </div>
            </TabsContent>
          </Tabs>
        )}
      </AppLayout>
    </>
  );
}
