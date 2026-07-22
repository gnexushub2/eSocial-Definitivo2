import { useState, useEffect } from "react";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { UserPlus, Pencil, Trash2, ShieldCheck, Building2, Users, Check, X, Briefcase, Link2, Copy, CheckCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";

const ROLES = [
  { value: "admin", label: "Administrador", icon: ShieldCheck, color: "text-rose-600 bg-rose-500/10" },
  { value: "colaborador", label: "Colaborador", icon: Users, color: "text-blue-600 bg-blue-500/10" },
  { value: "empresa", label: "Empresa", icon: Building2, color: "text-emerald-600 bg-emerald-500/10" },
  { value: "escritorio", label: "Escritório", icon: Briefcase, color: "text-violet-600 bg-violet-500/10" },
];

interface ApiUser {
  id: number;
  username: string;
  name: string;
  role: string;
  cliente: string | null;
  active: boolean;
  createdAt: string;
}

interface ClienteAdmin {
  id: number;
  nome: string;
}

interface FormState {
  username: string;
  password: string;
  name: string;
  role: string;
  cliente: string;
  active: boolean;
}

const empty: FormState = { username: "", password: "", name: "", role: "colaborador", cliente: "", active: true };

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch(path: string, options?: RequestInit) {
  return fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
}

function buildResetUrl(token: string): string {
  const origin = window.location.origin;
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return `${origin}${base}/alterar-senha/${token}`;
}

function RoleBadge({ role }: { role: string }) {
  const r = ROLES.find((x) => x.value === role) ?? ROLES[1];
  const Icon = r.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full", r.color)}>
      <Icon className="h-3 w-3" />{r.label}
    </span>
  );
}

function avatarColor(role: string) {
  if (role === "admin") return "bg-rose-500/10 text-rose-600";
  if (role === "empresa") return "bg-emerald-500/10 text-emerald-600";
  if (role === "escritorio") return "bg-violet-500/10 text-violet-600";
  return "bg-blue-500/10 text-blue-600";
}

export default function Usuarios() {
  const { toast } = useToast();
  const { user: me } = useAuth();
  const [users, setUsers] = useState<ApiUser[]>([]);
  const [clientes, setClientes] = useState<ClienteAdmin[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(empty);
  const [saving, setSaving] = useState(false);

  // Reset link dialog
  const [resetLink, setResetLink] = useState<string | null>(null);
  const [resetUserName, setResetUserName] = useState("");
  const [generatingReset, setGeneratingReset] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  async function loadUsers() {
    setLoading(true);
    try {
      const res = await apiFetch("/api/users");
      if (res.ok) setUsers(await res.json() as ApiUser[]);
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }

  useEffect(() => {
    loadUsers();
    // Load clientes from admin table
    fetch(`${BASE}/api/admin/clientes`, { credentials: "include" })
      .then((r) => r.ok ? r.json() : [])
      .then((data) => setClientes(data as ClienteAdmin[]))
      .catch(() => {});
  }, []);

  if (!loaded && !loading) loadUsers();

  const set = (key: keyof FormState) => (val: string | boolean) =>
    setForm((f) => ({ ...f, [key]: val }));

  function startCreate() {
    setForm(empty);
    setEditId(null);
    setShowForm(true);
  }

  function startEdit(u: ApiUser) {
    setForm({ username: u.username, password: "", name: u.name, role: u.role, cliente: u.cliente ?? "", active: u.active });
    setEditId(u.id);
    setShowForm(true);
  }

  function cancelForm() { setShowForm(false); setEditId(null); }

  const needsCliente = form.role === "empresa" || form.role === "escritorio";

  async function saveUser() {
    if (!form.username || !form.name || !form.role) {
      toast({ title: "Preencha todos os campos obrigatórios", variant: "destructive" }); return;
    }
    if (!editId && !form.password) {
      toast({ title: "Senha é obrigatória para novo usuário", variant: "destructive" }); return;
    }
    setSaving(true);
    try {
      const body: Record<string, unknown> = { username: form.username, name: form.name, role: form.role, active: form.active };
      if (form.password) body.password = form.password;
      if (needsCliente) body.cliente = form.cliente || null;
      else body.cliente = null;

      const res = editId
        ? await apiFetch(`/api/users/${editId}`, { method: "PATCH", body: JSON.stringify(body) })
        : await apiFetch("/api/users", { method: "POST", body: JSON.stringify(body) });

      if (!res.ok) {
        const err = await res.json() as { error: string };
        toast({ title: err.error ?? "Erro ao salvar", variant: "destructive" }); return;
      }
      toast({ title: editId ? "Usuário atualizado" : "Usuário criado" });
      setShowForm(false);
      setEditId(null);
      loadUsers();
    } finally { setSaving(false); }
  }

  async function deleteUser(u: ApiUser) {
    if (u.id === me?.id) { toast({ title: "Não é possível excluir seu próprio usuário", variant: "destructive" }); return; }
    if (!confirm(`Excluir usuário "${u.name}"?`)) return;
    await apiFetch(`/api/users/${u.id}`, { method: "DELETE" });
    toast({ title: "Usuário excluído" });
    loadUsers();
  }

  async function toggleActive(u: ApiUser) {
    await apiFetch(`/api/users/${u.id}`, {
      method: "PATCH",
      body: JSON.stringify({ active: !u.active }),
    });
    loadUsers();
  }

  async function generateResetLink(u: ApiUser) {
    setGeneratingReset(u.id);
    try {
      const res = await apiFetch(`/api/users/${u.id}/reset-link`, { method: "POST" });
      if (!res.ok) { toast({ title: "Erro ao gerar link", variant: "destructive" }); return; }
      const { token } = await res.json() as { token: string };
      setResetUserName(u.name);
      setResetLink(buildResetUrl(token));
      setCopied(false);
    } finally {
      setGeneratingReset(null);
    }
  }

  async function copyLink() {
    if (!resetLink) return;
    await navigator.clipboard.writeText(resetLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <AppLayout
      title="Gerenciamento de Usuários"
      actions={
        <Button size="sm" onClick={startCreate}>
          <UserPlus className="h-3.5 w-3.5 mr-1.5" />
          Novo Usuário
        </Button>
      }
    >
      <div className="max-w-3xl space-y-4">

        {/* Create / Edit Form */}
        {showForm && (
          <Card className="border-primary/30 bg-primary/2">
            <CardContent className="pt-5">
              <p className="text-sm font-semibold mb-4">{editId ? "Editar Usuário" : "Novo Usuário"}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Nome completo *</Label>
                  <Input value={form.name} onChange={(e) => set("name")(e.target.value)} placeholder="Nome do usuário" />
                </div>
                <div className="space-y-1.5">
                  <Label>Nome de usuário (login) *</Label>
                  <Input value={form.username} onChange={(e) => set("username")(e.target.value)} placeholder="ex: joao.silva" autoComplete="off" />
                </div>
                <div className="space-y-1.5">
                  <Label>Senha {editId ? "(deixe em branco para manter)" : "*"}</Label>
                  <Input type="password" value={form.password} onChange={(e) => set("password")(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
                </div>
                <div className="space-y-1.5">
                  <Label>Tipo de acesso *</Label>
                  <Select value={form.role} onValueChange={(v) => { set("role")(v); set("cliente")(""); }}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {ROLES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                {/* Cliente vinculado — for empresa and escritorio roles */}
                {needsCliente && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Cliente vinculado</Label>
                    <Select value={form.cliente || "__none__"} onValueChange={(v) => set("cliente")(v === "__none__" ? "" : v)}>
                      <SelectTrigger><SelectValue placeholder="Selecione o cliente" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">Nenhum</SelectItem>
                        {clientes.map((c) => <SelectItem key={c.id} value={c.nome}>{c.nome}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    {form.role === "empresa" && (
                      <p className="text-xs text-muted-foreground">O usuário Empresa só acessa os formulários do cliente vinculado</p>
                    )}
                    {form.role === "escritorio" && (
                      <p className="text-xs text-muted-foreground">O usuário Escritório entra direto na tela de transmissões (somente leitura)</p>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select value={form.active ? "true" : "false"} onValueChange={(v) => set("active")(v === "true")}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="true">Ativo</SelectItem>
                      <SelectItem value="false">Inativo</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex gap-2 mt-5 justify-end">
                <Button variant="outline" onClick={cancelForm}>Cancelar</Button>
                <Button onClick={saveUser} disabled={saving}>{saving ? "Salvando..." : (editId ? "Salvar Alterações" : "Criar Usuário")}</Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* User List */}
        {loading ? (
          <div className="text-sm text-muted-foreground py-10 text-center">Carregando...</div>
        ) : users.length === 0 ? (
          <div className="text-sm text-muted-foreground py-10 text-center">Nenhum usuário cadastrado</div>
        ) : (
          <div className="space-y-2">
            {users.map((u) => (
              <Card key={u.id} className={cn("border-border", !u.active && "opacity-50")}>
                <CardContent className="p-0">
                  <div className="flex items-center gap-3 px-5 py-3.5">
                    <div className={cn(
                      "h-9 w-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0",
                      avatarColor(u.role)
                    )}>
                      {u.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium truncate">{u.name}</p>
                        {!u.active && <span className="text-xs text-muted-foreground">(inativo)</span>}
                        {u.id === me?.id && <span className="text-xs text-primary font-medium">(você)</span>}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <span className="text-xs text-muted-foreground font-mono">{u.username}</span>
                        <RoleBadge role={u.role} />
                        {u.cliente && <span className="text-xs text-muted-foreground">· {u.cliente}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="ghost" size="icon" className={cn("h-8 w-8", u.active ? "text-muted-foreground" : "text-emerald-600")}
                        title={u.active ? "Desativar" : "Ativar"}
                        onClick={() => toggleActive(u)}
                        disabled={u.id === me?.id}
                      >
                        {u.active ? <X className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                      </Button>
                      <Button
                        variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground"
                        title="Gerar link de alteração de senha"
                        onClick={() => generateResetLink(u)}
                        disabled={generatingReset === u.id}
                      >
                        <Link2 className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" onClick={() => startEdit(u)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => deleteUser(u)}
                        disabled={u.id === me?.id}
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

        {/* Role legend */}
        <div className="flex flex-wrap gap-3 pt-2 border-t border-border">
          {ROLES.map((r) => {
            const Icon = r.icon;
            return (
              <div key={r.value} className="flex items-center gap-1.5">
                <span className={cn("inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full", r.color)}>
                  <Icon className="h-3 w-3" />{r.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Reset link dialog */}
      <Dialog open={!!resetLink} onOpenChange={(open) => { if (!open) setResetLink(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Link2 className="h-4 w-4" /> Link de alteração de senha
            </DialogTitle>
            <DialogDescription>
              Copie o link abaixo e envie para <strong>{resetUserName}</strong>. O link expira em 48 horas.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-1">
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={resetLink ?? ""}
                className="text-xs font-mono bg-muted"
                onClick={e => (e.target as HTMLInputElement).select()}
              />
              <Button
                size="icon"
                variant={copied ? "default" : "outline"}
                className="shrink-0 h-9 w-9"
                onClick={copyLink}
                title="Copiar link"
              >
                {copied ? <CheckCheck className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            {copied && (
              <p className="text-xs text-emerald-600 font-medium">Link copiado para a área de transferência!</p>
            )}
            <p className="text-xs text-muted-foreground">
              Envie este link por e-mail, WhatsApp ou qualquer outro canal seguro. Ao acessar, o usuário poderá definir uma nova senha sem precisar da senha atual.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
