import { useState, useEffect } from "react";
import { useSearch } from "wouter";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Briefcase, Plus, Pencil, Trash2, ArrowLeft } from "lucide-react";
import { Link } from "wouter";
import type { ClienteAdmin } from "./AdminClientes";

interface Escritorio {
  id: number;
  nome: string;
  clienteId: number;
  email: string | null;
  telefone: string | null;
  createdAt: string;
}

interface FormState {
  nome: string;
  clienteId: string;
  email: string;
  telefone: string;
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch(path: string, options?: RequestInit) {
  return fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
}

export default function AdminEscritorios() {
  const { toast } = useToast();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const preselectedClienteId = params.get("clienteId") ?? "";
  const preselectedClienteNome = params.get("clienteNome") ?? "";

  const [clientes, setClientes] = useState<ClienteAdmin[]>([]);
  const [escritorios, setEscritorios] = useState<Escritorio[]>([]);
  const [filtroClienteId, setFiltroClienteId] = useState<string>(preselectedClienteId);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>({
    nome: "", clienteId: preselectedClienteId, email: "", telefone: ""
  });
  const [saving, setSaving] = useState(false);

  async function loadClientes() {
    const res = await apiFetch("/api/admin/clientes");
    if (res.ok) setClientes(await res.json() as ClienteAdmin[]);
  }

  async function loadEscritorios(clienteId?: string) {
    setLoading(true);
    try {
      const qs = clienteId ? `?clienteId=${clienteId}` : "";
      const res = await apiFetch(`/api/admin/escritorios${qs}`);
      if (res.ok) setEscritorios(await res.json() as Escritorio[]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadClientes();
    loadEscritorios(filtroClienteId || undefined);
  }, []);

  function handleFiltroChange(val: string) {
    const v = val === "__all__" ? "" : val;
    setFiltroClienteId(v);
    loadEscritorios(v || undefined);
  }

  const set = (key: keyof FormState) => (val: string) =>
    setForm((f) => ({ ...f, [key]: val }));

  function startCreate() {
    setForm({ nome: "", clienteId: filtroClienteId || "", email: "", telefone: "" });
    setEditId(null);
    setShowForm(true);
  }

  function startEdit(e: Escritorio) {
    setForm({ nome: e.nome, clienteId: String(e.clienteId), email: e.email ?? "", telefone: e.telefone ?? "" });
    setEditId(e.id);
    setShowForm(true);
  }

  function cancelForm() { setShowForm(false); setEditId(null); }

  async function saveEscritorio() {
    if (!form.nome.trim() || !form.clienteId) {
      toast({ title: "Nome e cliente são obrigatórios", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const body = {
        nome: form.nome.trim(),
        clienteId: Number(form.clienteId),
        email: form.email.trim() || null,
        telefone: form.telefone.trim() || null,
      };
      const res = editId
        ? await apiFetch(`/api/admin/escritorios/${editId}`, { method: "PATCH", body: JSON.stringify(body) })
        : await apiFetch("/api/admin/escritorios", { method: "POST", body: JSON.stringify(body) });

      if (!res.ok) {
        const err = await res.json() as { error: string };
        toast({ title: err.error ?? "Erro ao salvar", variant: "destructive" });
        return;
      }
      toast({ title: editId ? "Escritório atualizado" : "Escritório criado com sucesso" });
      setShowForm(false);
      setEditId(null);
      loadEscritorios(filtroClienteId || undefined);
    } finally { setSaving(false); }
  }

  async function deleteEscritorio(e: Escritorio) {
    if (!confirm(`Excluir escritório "${e.nome}"?`)) return;
    const res = await apiFetch(`/api/admin/escritorios/${e.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast({ title: "Erro ao excluir escritório", variant: "destructive" });
      return;
    }
    toast({ title: "Escritório excluído" });
    loadEscritorios(filtroClienteId || undefined);
  }

  function getClienteNome(id: number) {
    return clientes.find((c) => c.id === id)?.nome ?? `Cliente #${id}`;
  }

  return (
    <AppLayout
      title={preselectedClienteNome ? `Escritórios — ${preselectedClienteNome}` : "Escritórios Informantes"}
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/clientes">
              <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
              Voltar para Clientes
            </Link>
          </Button>
          <Button size="sm" onClick={startCreate}>
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            Novo Escritório
          </Button>
        </div>
      }
    >
      <div className="max-w-3xl space-y-4">

        {/* Filtro por cliente */}
        <div className="flex items-center gap-3">
          <Label className="text-sm shrink-0">Filtrar por cliente:</Label>
          <Select value={filtroClienteId || "__all__"} onValueChange={handleFiltroChange}>
            <SelectTrigger className="w-64">
              <SelectValue placeholder="Todos os clientes" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos os clientes</SelectItem>
              {clientes.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>{c.nome}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Formulário */}
        {showForm && (
          <Card className="border-primary/30 bg-primary/2">
            <CardContent className="pt-5">
              <p className="text-sm font-semibold mb-4">{editId ? "Editar Escritório" : "Novo Escritório Informante"}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Cliente vinculado *</Label>
                  <Select value={form.clienteId || "__none__"} onValueChange={(v) => set("clienteId")(v === "__none__" ? "" : v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o cliente" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Selecione o cliente</SelectItem>
                      {clientes.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>{c.nome}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    O escritório só aparecerá para seleção nos formulários deste cliente
                  </p>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Nome do escritório *</Label>
                  <Input
                    value={form.nome}
                    onChange={(e) => set("nome")(e.target.value)}
                    placeholder="Ex: Escritório Contábil Ltda"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>E-mail</Label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => set("email")(e.target.value)}
                    placeholder="contato@escritorio.adv.br"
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
                <Button onClick={saveEscritorio} disabled={saving}>
                  {saving ? "Salvando..." : editId ? "Salvar Alterações" : "Criar Escritório"}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Lista */}
        {loading ? (
          <div className="text-sm text-muted-foreground py-10 text-center">Carregando...</div>
        ) : escritorios.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Briefcase className="h-10 w-10 text-muted-foreground/30 mb-3" />
            <p className="text-sm font-medium text-foreground/60">Nenhum escritório cadastrado</p>
            <p className="text-xs text-muted-foreground mt-1">
              {filtroClienteId ? "Nenhum escritório para este cliente" : "Clique em \"Novo Escritório\" para começar"}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {escritorios.map((e) => (
              <Card key={e.id} className="border-border hover:border-primary/30 transition-colors">
                <CardContent className="p-0">
                  <div className="flex items-center gap-3 px-5 py-3.5">
                    <div className="h-9 w-9 rounded-lg flex items-center justify-center text-sm font-bold shrink-0 bg-violet-500/10 text-violet-600">
                      {e.nome.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{e.nome}</p>
                      <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                        <span className="text-xs text-muted-foreground">
                          Cliente: <span className="font-medium">{getClienteNome(e.clienteId)}</span>
                        </span>
                        {e.email && <span className="text-xs text-muted-foreground">{e.email}</span>}
                        {e.telefone && <span className="text-xs text-muted-foreground">{e.telefone}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground"
                        onClick={() => startEdit(e)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => deleteEscritorio(e)}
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
          Total: {escritorios.length} escritório{escritorios.length !== 1 ? "s" : ""} cadastrado{escritorios.length !== 1 ? "s" : ""}
        </p>
      </div>
    </AppLayout>
  );
}
