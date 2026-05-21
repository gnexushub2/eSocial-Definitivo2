import { useState, useEffect } from "react";
import { Link } from "wouter";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Users, ArrowRight, Send, Building2 } from "lucide-react";

interface ClienteAdmin {
  id: number;
  nome: string;
  cnpj: string | null;
  totalColaboradores: number;
}

const COLORS = [
  "bg-blue-500/10 text-blue-600",
  "bg-emerald-500/10 text-emerald-600",
  "bg-violet-500/10 text-violet-600",
  "bg-amber-500/10 text-amber-600",
  "bg-rose-500/10 text-rose-600",
  "bg-cyan-500/10 text-cyan-600",
  "bg-orange-500/10 text-orange-600",
  "bg-indigo-500/10 text-indigo-600",
  "bg-teal-500/10 text-teal-600",
  "bg-pink-500/10 text-pink-600",
  "bg-lime-500/10 text-lime-600",
  "bg-sky-500/10 text-sky-600",
  "bg-fuchsia-500/10 text-fuchsia-600",
];

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function Clientes() {
  const [clientes, setClientes] = useState<ClienteAdmin[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch(`${BASE}/api/clientes`, { credentials: "include" })
      .then((r) => r.json())
      .then((data) => setClientes(data as ClienteAdmin[]))
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  return (
    <AppLayout
      title="Clientes"
      actions={
        <Button asChild>
          <Link href="/nova-transmissao">
            <Send className="h-4 w-4 mr-2" />
            Nova Transmissao
          </Link>
        </Button>
      }
    >
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">
          Selecione um cliente para gerenciar os colaboradores e transmissoes.
        </p>

        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Card key={i} className="border-border animate-pulse">
                <CardContent className="p-5">
                  <div className="h-10 w-10 rounded-lg bg-muted mb-4" />
                  <div className="h-4 w-24 bg-muted rounded mb-2" />
                  <div className="h-3 w-16 bg-muted rounded" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : clientes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Building2 className="h-12 w-12 text-muted-foreground/20 mb-4" />
            <p className="text-sm font-medium text-foreground/60">Nenhum cliente cadastrado</p>
            <p className="text-xs text-muted-foreground mt-1">
              Acesse <strong>Administração → Ger. Clientes</strong> para cadastrar clientes
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {clientes.map((c, idx) => {
              const colorClass = COLORS[idx % COLORS.length];
              return (
                <Link key={c.id} href={`/clientes/${encodeURIComponent(c.nome)}`}>
                  <Card className="border-border hover:border-primary/40 hover:shadow-md transition-all cursor-pointer group h-full">
                    <CardContent className="p-5 flex flex-col gap-3">
                      <div className={`h-10 w-10 rounded-lg flex items-center justify-center text-sm font-bold ${colorClass}`}>
                        {getInitials(c.nome)}
                      </div>
                      <div className="flex-1">
                        <p className="font-semibold text-sm text-foreground group-hover:text-primary transition-colors leading-snug">
                          {c.nome}
                        </p>
                        {c.cnpj && (
                          <p className="text-xs text-muted-foreground font-mono mt-0.5">{c.cnpj}</p>
                        )}
                        <div className="flex items-center gap-1 mt-1.5 text-xs text-muted-foreground">
                          <Users className="h-3 w-3" />
                          <span>{c.totalColaboradores} colaborador{c.totalColaboradores !== 1 ? "es" : ""}</span>
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/40 group-hover:text-primary transition-colors" />
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
