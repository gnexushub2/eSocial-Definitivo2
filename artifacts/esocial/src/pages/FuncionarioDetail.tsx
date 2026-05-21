import { useState } from "react";
import { useParams, Link } from "wouter";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  useGetEmployee,
  getGetEmployeeQueryKey,
  useUpdateEmployee,
  getListEmployeesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Save } from "lucide-react";

const motivoOptions = [
  { value: "01", label: "01 — Pedido demissao" },
  { value: "02", label: "02 — Rescisao sem justa causa" },
  { value: "03", label: "03 — Rescisao por justa causa" },
  { value: "04", label: "04 — Termino de contrato" },
  { value: "05", label: "05 — Transferencia" },
  { value: "99", label: "99 — Outros" },
];

export default function FuncionarioDetail() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const { toast } = useToast();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);

  const { data: emp, isLoading } = useGetEmployee(id, {
    query: { enabled: !!id, queryKey: getGetEmployeeQueryKey(id) },
  });

  const [form, setForm] = useState<Record<string, string>>({});

  const update = useUpdateEmployee({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getGetEmployeeQueryKey(id) });
        qc.invalidateQueries({ queryKey: getListEmployeesQueryKey() });
        toast({ title: "Colaborador atualizado" });
        setEditing(false);
      },
      onError: () => toast({ title: "Erro ao atualizar", variant: "destructive" }),
    },
  });

  function startEdit() {
    if (!emp) return;
    setForm({
      cliente: emp.cliente ?? "",
      nome: emp.nome,
      cpf: emp.cpf,
      matricula: emp.matricula,
      dataAdmissao: emp.dataAdmissao,
      dataDesligamento: emp.dataDesligamento,
      motivoDesligamento: emp.motivoDesligamento,
      cargo: emp.cargo,
      salario: String(emp.salario),
      avisosPrevios: emp.avisosPrevios ?? "",
      fgtsValor: emp.fgtsValor != null ? String(emp.fgtsValor) : "",
      fgtsMes: emp.fgtsMes ?? "",
    });
    setEditing(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    update.mutate({
      id,
      data: {
        cliente: form.cliente || undefined,
        nome: form.nome,
        cpf: form.cpf,
        matricula: form.matricula,
        dataAdmissao: form.dataAdmissao,
        dataDesligamento: form.dataDesligamento,
        motivoDesligamento: form.motivoDesligamento,
        cargo: form.cargo,
        salario: parseFloat(form.salario),
        avisosPrevios: form.avisosPrevios || undefined,
        fgtsValor: form.fgtsValor ? parseFloat(form.fgtsValor) : undefined,
        fgtsMes: form.fgtsMes || undefined,
      },
    });
  }

  if (isLoading) {
    return <AppLayout title="Colaborador"><div className="text-sm text-muted-foreground">Carregando...</div></AppLayout>;
  }
  if (!emp) {
    return <AppLayout title="Colaborador"><p className="text-sm text-muted-foreground">Nao encontrado.</p></AppLayout>;
  }

  const backHref = emp.cliente ? `/clientes/${encodeURIComponent(emp.cliente)}` : "/clientes";

  const fields = [
    { label: "Cliente", key: "cliente", value: emp.cliente ?? "—" },
    { label: "Nome", key: "nome", value: emp.nome },
    { label: "CPF", key: "cpf", value: emp.cpf },
    { label: "Matrícula", key: "matricula", value: emp.matricula },
    { label: "Cargo", key: "cargo", value: emp.cargo },
    { label: "Data Admissão", key: "dataAdmissao", value: emp.dataAdmissao },
    { label: "Data Desligamento", key: "dataDesligamento", value: emp.dataDesligamento },
    { label: "Salário", key: "salario", value: `R$ ${Number(emp.salario).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` },
    { label: "FGTS Valor", key: "fgtsValor", value: emp.fgtsValor != null ? `R$ ${Number(emp.fgtsValor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : "—" },
    { label: "FGTS Mês", key: "fgtsMes", value: emp.fgtsMes ?? "—" },
    { label: "Avisos Prévios", key: "avisosPrevios", value: emp.avisosPrevios ?? "—" },
  ];

  return (
    <AppLayout
      title={emp.nome}
      actions={
        <div className="flex items-center gap-2">
          {!editing && (
            <Button size="sm" variant="outline" onClick={startEdit} data-testid="button-edit-employee">
              Editar
            </Button>
          )}
          <Button variant="ghost" size="sm" asChild>
            <Link href={backHref}>
              <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
              Voltar
            </Link>
          </Button>
        </div>
      }
    >
      <div className="max-w-2xl">
        {editing ? (
          <form onSubmit={handleSave}>
            <Card className="border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">Editar Colaborador</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cliente">Cliente</Label>
                  <Input
                    id="cliente"
                    data-testid="input-cliente"
                    value={form.cliente ?? ""}
                    onChange={(e) => setForm((f) => ({ ...f, cliente: e.target.value }))}
                  />
                </div>
                {["nome", "cpf", "matricula", "cargo", "dataAdmissao", "dataDesligamento"].map((key) => (
                  <div key={key} className="space-y-1.5">
                    <Label htmlFor={key} className="capitalize">{key.replace(/([A-Z])/g, " $1").trim()}</Label>
                    <Input
                      id={key}
                      data-testid={`input-${key}`}
                      value={form[key] ?? ""}
                      onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                    />
                  </div>
                ))}
                <div className="space-y-1.5">
                  <Label>Motivo Desligamento</Label>
                  <Select value={form.motivoDesligamento} onValueChange={(v) => setForm((f) => ({ ...f, motivoDesligamento: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {motivoOptions.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {["salario", "fgtsValor", "fgtsMes", "avisosPrevios"].map((key) => (
                  <div key={key} className="space-y-1.5">
                    <Label htmlFor={key} className="capitalize">{key.replace(/([A-Z])/g, " $1").trim()}</Label>
                    <Input
                      id={key}
                      data-testid={`input-${key}`}
                      value={form[key] ?? ""}
                      onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                    />
                  </div>
                ))}
                <div className="flex gap-2 pt-2">
                  <Button type="submit" disabled={update.isPending} data-testid="button-save-employee">
                    <Save className="h-3.5 w-3.5 mr-1.5" />
                    {update.isPending ? "Salvando..." : "Salvar"}
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancelar</Button>
                </div>
              </CardContent>
            </Card>
          </form>
        ) : (
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Dados do Colaborador</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border">
              {fields.map(({ label, value }) => (
                <div key={label} className="flex justify-between py-2.5 text-sm">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="font-medium text-right max-w-[60%]">{value}</span>
                </div>
              ))}
              <div className="flex justify-between py-2.5 text-sm">
                <span className="text-muted-foreground">Motivo Desligamento</span>
                <span className="font-medium">{motivoOptions.find((o) => o.value === emp.motivoDesligamento)?.label ?? emp.motivoDesligamento}</span>
              </div>
              {emp.transmissionId && (
                <div className="flex justify-between py-2.5 text-sm">
                  <span className="text-muted-foreground">Transmissão</span>
                  <Link href={`/transmissoes/${emp.transmissionId}`} className="text-primary hover:underline font-medium">
                    #{emp.transmissionId}
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </AppLayout>
  );
}
