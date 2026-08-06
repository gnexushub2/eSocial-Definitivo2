import { Link } from "wouter";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import StatusBadge from "@/components/StatusBadge";
import {
  useGetDashboardSummary,
  getGetDashboardSummaryQueryKey,
  useGetRecentTransmissions,
  getGetRecentTransmissionsQueryKey,
} from "@workspace/api-client-react";
import { Send, Users, CheckCircle2, XCircle, Clock, ShieldCheck, ArrowRight } from "lucide-react";

export default function Dashboard() {
  const { data: summary, isLoading: loadingSummary } = useGetDashboardSummary({
    query: { queryKey: getGetDashboardSummaryQueryKey() },
  });
  const { data: recent, isLoading: loadingRecent } = useGetRecentTransmissions({
    query: { queryKey: getGetRecentTransmissionsQueryKey() },
  });

  const stats = [
    {
      label: "Total de Transmissoes",
      value: summary?.totalTransmissions ?? 0,
      icon: Send,
      color: "text-primary",
      bg: "bg-primary/10",
    },
    {
      label: "Funcionarios",
      value: summary?.totalEmployees ?? 0,
      icon: Users,
      color: "text-chart-5",
      bg: "bg-chart-5/10",
    },
    {
      label: "Lotes recebidos",
      value: summary?.sentCount ?? 0,
      icon: CheckCircle2,
      color: "text-chart-2",
      bg: "bg-chart-2/10",
    },
    {
      label: "Com Erro",
      value: summary?.errorCount ?? 0,
      icon: XCircle,
      color: "text-destructive",
      bg: "bg-destructive/10",
    },
    {
      label: "Pendentes",
      value: summary?.pendingCount ?? 0,
      icon: Clock,
      color: "text-chart-3",
      bg: "bg-chart-3/10",
    },
    {
      label: "Certificados Ativos",
      value: summary?.activeCertificates ?? 0,
      icon: ShieldCheck,
      color: "text-primary",
      bg: "bg-primary/10",
    },
  ];

  return (
    <AppLayout
      title="Dashboard"
      actions={
        <Button asChild>
          <Link href="/nova-transmissao">
            <Send className="h-4 w-4 mr-2" />
            Nova Transmissao
          </Link>
        </Button>
      }
    >
      <div className="space-y-8">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <Card key={stat.label} className="border-border">
                <CardContent className="pt-5 pb-4">
                  <div className={`inline-flex p-2 rounded-md ${stat.bg} mb-3`}>
                    <Icon className={`h-4 w-4 ${stat.color}`} />
                  </div>
                  <p className="text-2xl font-bold text-foreground leading-none mb-1">
                    {loadingSummary ? "—" : stat.value}
                  </p>
                  <p className="text-xs text-muted-foreground leading-tight">{stat.label}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card className="border-border">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base font-semibold">Transmissoes Recentes</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/transmissoes">
                Ver todas
                <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {loadingRecent ? (
              <div className="px-6 py-8 text-center text-sm text-muted-foreground">Carregando...</div>
            ) : !recent || recent.length === 0 ? (
              <div className="px-6 py-8 text-center text-sm text-muted-foreground">
                Nenhuma transmissao ainda.{" "}
                <Link href="/nova-transmissao" className="text-primary hover:underline">
                  Criar a primeira
                </Link>
              </div>
            ) : (
              <table className="w-full text-sm" data-testid="table-recent-transmissions">
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">ID</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">CNPJ</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Tipo</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Status</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Funcionarios</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">Data</th>
                    <th className="px-6 py-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recent.map((tx) => (
                    <tr key={tx.id} className="hover:bg-muted/30 transition-colors" data-testid={`row-transmission-${tx.id}`}>
                      <td className="px-6 py-3 font-mono text-xs text-muted-foreground">#{tx.id}</td>
                      <td className="px-6 py-3 font-mono text-xs">{tx.cnpjEmpregador}</td>
                      <td className="px-6 py-3">
                        <span className="text-xs font-medium bg-primary/10 text-primary px-2 py-0.5 rounded">{tx.eventType}</span>
                      </td>
                      <td className="px-6 py-3"><StatusBadge status={tx.status} /></td>
                      <td className="px-6 py-3 text-muted-foreground">{tx.employeeCount}</td>
                      <td className="px-6 py-3 text-muted-foreground text-xs">{new Date(tx.createdAt).toLocaleDateString("pt-BR")}</td>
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
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
