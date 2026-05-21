import { Link } from "wouter";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import StatusBadge from "@/components/StatusBadge";
import {
  useListTransmissions,
  getListTransmissionsQueryKey,
} from "@workspace/api-client-react";
import { Send, ArrowRight, Plus } from "lucide-react";

export default function Transmissoes() {
  const { data: transmissions, isLoading } = useListTransmissions({
    query: { queryKey: getListTransmissionsQueryKey() },
  });

  return (
    <AppLayout
      title="Transmissoes"
      actions={
        <Button asChild>
          <Link href="/nova-transmissao">
            <Plus className="h-4 w-4 mr-2" />
            Nova Transmissao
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
            <p className="text-sm text-muted-foreground">Nenhuma transmissao realizada</p>
            <Button asChild size="sm" variant="outline">
              <Link href="/nova-transmissao">Criar primeira transmissao</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-border overflow-hidden">
          <table className="w-full text-sm" data-testid="table-transmissions">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">ID</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">CNPJ Empregador</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Evento</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Ambiente</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Funcionarios</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Protocolo</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Data</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {[...transmissions].reverse().map((tx) => (
                <tr
                  key={tx.id}
                  className="hover:bg-muted/20 transition-colors"
                  data-testid={`row-transmission-${tx.id}`}
                >
                  <td className="px-6 py-3 font-mono text-xs text-muted-foreground">#{tx.id}</td>
                  <td className="px-6 py-3 font-mono text-xs">{tx.cnpjEmpregador}</td>
                  <td className="px-6 py-3">
                    <span className="text-xs font-medium bg-primary/10 text-primary px-2 py-0.5 rounded">{tx.eventType}</span>
                  </td>
                  <td className="px-6 py-3 text-xs capitalize text-muted-foreground">{tx.ambiente}</td>
                  <td className="px-6 py-3"><StatusBadge status={tx.status} /></td>
                  <td className="px-6 py-3 text-muted-foreground text-center">{tx.employeeCount}</td>
                  <td className="px-6 py-3 font-mono text-xs text-muted-foreground">{tx.protocoloEsocial ?? "—"}</td>
                  <td className="px-6 py-3 text-xs text-muted-foreground">
                    {new Date(tx.createdAt).toLocaleDateString("pt-BR")}
                  </td>
                  <td className="px-6 py-3">
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/transmissoes/${tx.id}`}>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </AppLayout>
  );
}
