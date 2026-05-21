import { useState, useEffect } from "react";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Building2, Plus, Pencil, Trash2, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Link } from "wouter";

export interface ClienteAdmin {
  id: number;
  nome: string;
  cnpj: string | null;
  email: string | null;
  telefone: string | null;
  createdAt: string;
}

interface FormState {
  nome: string;
  cnpj: string;
  email: string;
  telefone: string;
}

const empty: FormState = { nome: "", cnpj: "", email: "", telefone: "" };

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch(path: string, options?: RequestInit) {
  return fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
}

export default function AdminClientes() {
  const { toast } = useToast();
  const [clientes, setClientes] = useState<ClienteAdmin[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(empty);
  const [saving, setSaving] = useState(false);

  async function loadClientes() {
    setLoading(true);
    try {
      const res = await apiFetch("/api/admin/clientes");
      if (res.ok) setClientes(await res.json() as ClienteAdmin[]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadClientes(); }, []);

  const set = (key: keyof FormState) => (val: string) =>
    setForm((f) => ({ ...f, [key]: val }));

  function startCreate() {
    setForm(empty);
    setEditId(null);
    setShowForm(true);
  }

  function startEdit(c: ClienteAdmin) {
    setForm({ nome: c.nome, cnpj: c.cnpj ?? "", email: c.email ?? "", telefone: c.telefone ?? "" });
    setEditId(c.id);
    setShowForm(true);
  }

  function cancelForm() { setShowForm(false); setEditId(null); }

  async function saveCliente() {
    if (!form.nome.trim()) {
      toast({ title: "Nome do cliente é obrigatório", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const body = {
        nome: form.nome.trim(),
        cnpj: form.cnpj.trim() || null,
        email: form.email.trim() || null,
        telefone: form.telefone.trim() || null,
      };
      const res = editId
        ? await apiFetch(`/api/admin/clientes/${editId}`, { method: "PATCH", body: JSON.stringify(body) })
        : await apiFetch("/api/admin/clientes", { method: "POST", body: JSON.stringify(body) });

      if (!res.ok) {
        const err = await res.json() as { error: string };
        toast({ title: err.error ?? "Erro ao salvar", variant: "destructive" });
        return;
      }
      toast({ title: editId ? "Cliente atualizado" : "Cliente criado com sucesso" });
      setShowForm(false);
      setEditId(null);
      loadClientes();
    } finally { setSaving(false); }
  }

  async function deleteCliente(c: ClienteAdmin) {
    if (!confirm(`Excluir cliente "${c.nome}"? Os escritórios vinculados também serão excluídos.`)) return;
    const res = await apiFetch(`/api/admin/clientes/${c.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast({ title: "Erro ao excluir cliente", variant: "destructive" });
      return;
    }
    toast({ title: "Cliente excluído" });
    loadClientes();
  }

  return (
    <AppLayout
      title="Gerenciamento de Clientes"
      actions={
        <Button size="sm" onClick={startCreate}>
          <Plus className="h-3.5 w-3.5 mr-1.5" />
          Novo Cliente
        </Button>
      }
    >
      <div className="max-w-3xl space-y-4">

        {showForm && (
          <Card className="border-primary/30 bg-primary/2">
            <CardContent className="pt-5">
              <p className="text-sm font-semibold mb-4">{editId ? "Editar Cliente" : "Novo Cliente"}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Nome do cliente *</Label>
                  <Input
                    value={form.nome}
                    onChange={(e) => set("nome")(e.target.value)}
                    placeholder="Ex: Uber, Mahle, Syngenta..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>CNPJ</Label>
                  <Input
                    value={form.cnpj}
                    onChange={(e) => set("cnpj")(e.target.value)}
                    placeholder="00.000.000/0000-00"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>E-mail</Label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => set("email")(e.target.value)}
                    placeholder="contato@empresa.com.br"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Telefone</Label>
                  <Input
                    value={form.telefone}
                    onChange={(e) => set("telefone")(e.target.value)}
                    placeholder="(11) 99999-9999"
                  />
                </div>
              </div>
              <div className="flex gap-2 mt-5 justify-end">
                <Button variant="outline" onClick={cancelForm}>Cancelar</Button>
                <Button onClick={saveCliente} disabled={saving}>
                  {saving ? "Salvando..." : editId ? "Salvar Alterações" : "Criar Cliente"}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {loading ? (
          <div className="text-sm text-muted-foreground py-10 text-center">Carregando...</div>
        ) : clientes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Building2 className="h-10 w-10 text-muted-foreground/30 mb-3" />
            <p className="text-sm font-medium text-foreground/60">Nenhum cliente cadastrado</p>
            <p className="text-xs text-muted-foreground mt-1">Clique em "Novo Cliente" para começar</p>
          </div>
        ) : (
          <div className="space-y-2">
            {clientes.map((c) => (
              <Card key={c.id} className="border-border hover:border-primary/30 transition-colors">
                <CardContent className="p-0">
                  <div className="flex items-center gap-3 px-5 py-3.5">
                    <div className={cn(
                      "h-9 w-9 rounded-lg flex items-center justify-center text-sm font-bold shrink-0",
                      "bg-blue-500/10 text-blue-600"
                    )}>
                      {c.nome.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{c.nome}</p>
                      <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                        {c.cnpj && <span className="text-xs text-muted-foreground font-mono">{c.cnpj}</span>}
                        {c.email && <span className="text-xs text-muted-foreground">{c.email}</span>}
                        {c.telefone && <span className="text-xs text-muted-foreground">{c.telefone}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Link href={`/admin/escritorios?clienteId=${c.id}&clienteNome=${encodeURIComponent(c.nome)}`}>
                        <Button variant="ghost" size="sm" className="h-8 text-xs text-muted-foreground gap-1">
                          Escritórios
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                      <Button
                        variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground"
                        onClick={() => startEdit(c)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => deleteCliente(c)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <p className="text-xs text-muted-foreground pt-2">
          Total: {clientes.length} cliente{clientes.length !== 1 ? "s" : ""} cadastrado{clientes.length !== 1 ? "s" : ""}
        </p>
      </div>
    </AppLayout>
  );
}
