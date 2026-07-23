import { useState } from "react";
import { Link, useLocation } from "wouter";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import StatusBadge from "@/components/StatusBadge";
import { useToast } from "@/hooks/use-toast";
import {
  useListTransmissions,
  getListTransmissionsQueryKey,
  type Transmission,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Send, ArrowRight, Plus, FileEdit, RotateCcw, RefreshCw } from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface CertOption { id: number; name: string; cpf: string; validUntil?: string | null; }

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
  const [certs, setCerts] = useState<CertOption[]>([]);
  const [certsLoaded, setCertsLoaded] = useState(false);

  // ── Retransmitir ──────────────────────────────────────────────────────────
  const [retryingId, setRetryingId] = useState<number | null>(null);

  function openRetifDialog(tx: Transmission) {
    setRetifTx(tx);
    setRetifNrRecS2500("");
    setRetifNrRecS2501("");
    setRetifCertId("original");
    if (!certsLoaded) {
      fetch(`${BASE}/api/certificates`)
        .then((r) => r.json())
        .then((data: CertOption[]) => { setCerts(Array.isArray(data) ? data : []); setCertsLoaded(true); })
        .catch(() => {});
    }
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
                {[...transmissions].reverse().map((tx) => {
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
                        <StatusBadge status={tx.status} />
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
        )}
      </AppLayout>
    </>
  );
}
