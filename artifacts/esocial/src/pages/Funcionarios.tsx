import { useState, useRef } from "react";
import { Link, useParams } from "wouter";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  useListEmployees,
  getListEmployeesQueryKey,
  useDeleteEmployee,
  useImportEmployees,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Users, Trash2, Upload, Plus, Search, ArrowRight, ArrowLeft } from "lucide-react";
import Papa from "papaparse";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const motivoLabels: Record<string, string> = {
  "01": "Pedido demissao",
  "02": "Rescisao sem justa causa",
  "03": "Rescisao por justa causa",
  "04": "Termino de contrato",
  "05": "Transferencia",
  "99": "Outros",
};

export default function Funcionarios() {
  const params = useParams<{ nome: string }>();
  const clienteNome = params.nome ? decodeURIComponent(params.nome) : undefined;

  const { toast } = useToast();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<Record<string, string>[]>([]);
  const [importFileName, setImportFileName] = useState("");

  const queryParams = clienteNome ? { cliente: clienteNome } : undefined;
  const queryKey = getListEmployeesQueryKey(queryParams);

  const { data: employees, isLoading } = useListEmployees(queryParams, {
    query: { queryKey },
  });

  const deleteEmployee = useDeleteEmployee({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListEmployeesQueryKey() });
        toast({ title: "Colaborador removido" });
      },
      onError: () => toast({ title: "Erro ao remover colaborador", variant: "destructive" }),
    },
  });

  const importEmployees = useImportEmployees({
    mutation: {
      onSuccess: (result) => {
        qc.invalidateQueries({ queryKey: getListEmployeesQueryKey() });
        toast({
          title: `${result.imported} colaborador(es) importado(s)`,
          description: result.errors.length > 0 ? `${result.errors.length} erro(s) encontrado(s)` : undefined,
        });
        setImportOpen(false);
        setImportPreview([]);
        setImportFileName("");
      },
      onError: () => toast({ title: "Erro ao importar", variant: "destructive" }),
    },
  });

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        setImportPreview(results.data as Record<string, string>[]);
      },
    });
  }

  function handleImport() {
    if (importPreview.length === 0) return;
    importEmployees.mutate({ data: { cliente: clienteNome ?? "", rows: importPreview } });
  }

  const filtered = employees?.filter(
    (e) =>
      e.nome.toLowerCase().includes(search.toLowerCase()) ||
      e.cpf.includes(search) ||
      e.matricula.includes(search)
  ) ?? [];

  const title = clienteNome ? `${clienteNome} — Colaboradores` : "Colaboradores";

  return (
    <AppLayout
      title={title}
      actions={
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/clientes">
              <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
              Clientes
            </Link>
          </Button>
          <Dialog open={importOpen} onOpenChange={setImportOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" data-testid="button-import-csv">
                <Upload className="h-4 w-4 mr-2" />
                Importar CSV
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Importar Colaboradores{clienteNome ? ` — ${clienteNome}` : ""}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 mt-2">
                <p className="text-xs text-muted-foreground">
                  O CSV deve conter as colunas: <code className="bg-muted px-1 rounded">nome, cpf, matricula, data_admissao, data_desligamento, motivo_desligamento, cargo, salario</code>
                </p>
                <div
                  className="border-2 border-dashed border-border rounded-md p-6 text-center cursor-pointer hover:border-primary transition-colors"
                  onClick={() => fileRef.current?.click()}
                >
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    className="hidden"
                    onChange={handleFileSelect}
                    data-testid="input-import-file"
                  />
                  {importFileName ? (
                    <p className="text-sm font-medium text-foreground">{importFileName}</p>
                  ) : (
                    <div className="space-y-1">
                      <Upload className="h-6 w-6 text-muted-foreground mx-auto" />
                      <p className="text-sm text-muted-foreground">Clique para selecionar CSV ou Excel</p>
                    </div>
                  )}
                </div>
                {importPreview.length > 0 && (
                  <div className="rounded-md bg-muted/30 p-3">
                    <p className="text-xs text-muted-foreground mb-1">{importPreview.length} linha(s) encontrada(s)</p>
                    <p className="text-xs text-muted-foreground">Primeiras colunas: {Object.keys(importPreview[0] as object).slice(0, 5).join(", ")}</p>
                  </div>
                )}
                <Button
                  className="w-full"
                  disabled={importPreview.length === 0 || importEmployees.isPending}
                  onClick={handleImport}
                  data-testid="button-confirm-import"
                >
                  {importEmployees.isPending ? "Importando..." : `Importar ${importPreview.length} registro(s)`}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
          <Button asChild data-testid="button-add-employee">
            <Link href={clienteNome ? `/clientes/${encodeURIComponent(clienteNome)}/novo` : "/clientes"}>
              <Plus className="h-4 w-4 mr-2" />
              Adicionar
            </Link>
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome, CPF ou matrícula..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="input-search-employees"
          />
        </div>

        {isLoading ? (
          <div className="text-sm text-muted-foreground">Carregando...</div>
        ) : filtered.length === 0 ? (
          <Card className="border-dashed border-2 border-border">
            <CardContent className="flex flex-col items-center justify-center py-16 gap-3">
              <Users className="h-10 w-10 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">
                {search ? "Nenhum colaborador encontrado" : "Nenhum colaborador cadastrado"}
              </p>
              {!search && (
                <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
                  <Upload className="h-3.5 w-3.5 mr-1.5" />
                  Importar CSV
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card className="border-border overflow-hidden">
            <table className="w-full text-sm" data-testid="table-employees">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  {["Nome", "CPF", "Matrícula", "Cargo", "Desligamento", "Motivo", "Salário", ""].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((emp) => (
                  <tr key={emp.id} className="hover:bg-muted/20 transition-colors" data-testid={`row-employee-${emp.id}`}>
                    <td className="px-4 py-3 font-medium">{emp.nome}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{emp.cpf}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{emp.matricula}</td>
                    <td className="px-4 py-3 text-xs">{emp.cargo}</td>
                    <td className="px-4 py-3 text-xs">{emp.dataDesligamento}</td>
                    <td className="px-4 py-3 text-xs">{motivoLabels[emp.motivoDesligamento] ?? emp.motivoDesligamento}</td>
                    <td className="px-4 py-3 text-xs">R$ {Number(emp.salario).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" asChild className="h-7 w-7 p-0">
                          <Link href={`/funcionarios/${emp.id}`}>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                              data-testid={`button-delete-employee-${emp.id}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Remover colaborador?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Esta ação não pode ser desfeita. {emp.nome} será permanentemente removido.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction
                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                onClick={() => deleteEmployee.mutate({ id: emp.id })}
                              >
                                Remover
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </AppLayout>
  );
}
