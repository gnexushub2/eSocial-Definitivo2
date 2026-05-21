import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useListProcessForms, getListProcessFormsQueryKey, useDeleteProcessForm } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { PlusCircle, FileText, Briefcase, ClipboardList, Trash2, ArrowRight } from "lucide-react";
import Formulario from "./Formulario";

type View = "list" | "form";

function fmtDate(iso: string) {
  try { return new Date(iso).toLocaleDateString("pt-BR"); } catch { return iso; }
}

export default function EscritorioView() {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [view, setView] = useState<View>("list");

  const { data: allForms, isLoading } = useListProcessForms({}, {
    query: { queryKey: getListProcessFormsQueryKey() },
  });

  const forms = allForms?.filter((f) =>
    user?.cliente ? f.cliente === user.cliente : true
  ) ?? [];

  const deleteMutation = useDeleteProcessForm({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListProcessFormsQueryKey() });
        toast({ title: "Formulário excluído" });
      },
      onError: () => toast({ title: "Erro ao excluir", variant: "destructive" }),
    },
  });

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-background/95 backdrop-blur px-6">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-violet-500/10 flex items-center justify-center shrink-0">
            <Briefcase className="h-4 w-4 text-violet-600" />
          </div>
          <div>
            <p className="text-sm font-medium">{user?.name}</p>
            {user?.cliente && (
              <p className="text-xs text-muted-foreground">Escritório · {user.cliente}</p>
            )}
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={logout}>Sair</Button>
      </header>

      <main className="max-w-4xl mx-auto p-6">
        {view === "form" ? (
          <div>
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h1 className="text-lg font-semibold">Novo Formulário de Processo</h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Preencha os dados do processo para o cliente{" "}
                  <span className="font-medium text-foreground">{user?.cliente}</span>
                </p>
              </div>
            </div>
            <Formulario
              lockedCliente={user?.cliente ?? undefined}
              onBack={() => setView("list")}
            />
          </div>
        ) : (
          <>
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h1 className="text-lg font-semibold">Formulários de Processo</h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {user?.cliente
                    ? `Formulários do cliente ${user.cliente}`
                    : "Seus formulários de processo"}
                </p>
              </div>
              <Button size="sm" onClick={() => setView("form")}>
                <PlusCircle className="h-3.5 w-3.5 mr-1.5" />
                Novo Formulário
              </Button>
            </div>

            {isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-16 rounded-lg bg-muted animate-pulse" />
                ))}
              </div>
            ) : forms.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
                <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center">
                  <ClipboardList className="h-8 w-8 text-muted-foreground" />
                </div>
                <div>
                  <p className="font-medium text-foreground">Nenhum formulário cadastrado</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Clique em "Novo Formulário" para começar
                  </p>
                </div>
                <Button onClick={() => setView("form")}>
                  <PlusCircle className="h-4 w-4 mr-2" />
                  Novo Formulário
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {forms.map((f) => (
                  <Card key={f.id} className="border-border hover:border-primary/30 transition-colors">
                    <CardContent className="p-0">
                      <div className="flex items-center gap-4 px-5 py-4">
                        <div className="h-9 w-9 rounded-lg bg-violet-500/10 flex items-center justify-center shrink-0">
                          <FileText className="h-4 w-4 text-violet-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">{f.nomeReclamante || "—"}</p>
                          <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                            <span className="text-xs text-muted-foreground">CPF: {f.cpfReclamante}</span>
                            {f.numeroProcesso && (
                              <span className="text-xs text-muted-foreground">Proc: {f.numeroProcesso}</span>
                            )}
                            {f.faseAtual && (
                              <span className="text-xs text-muted-foreground">{f.faseAtual}</span>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs text-muted-foreground">{fmtDate(f.createdAt)}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={() => {
                              if (confirm(`Excluir formulário de ${f.nomeReclamante}?`)) {
                                deleteMutation.mutate({ id: f.id });
                              }
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8" disabled>
                            <ArrowRight className="h-4 w-4 text-muted-foreground/40" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
