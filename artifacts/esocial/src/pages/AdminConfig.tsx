import { useState, useRef, useEffect } from "react";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Upload, Trash2, ImageIcon, Mail, MessageCircle, Save } from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function fetchLogo(): Promise<string | null> {
  try {
    const res = await fetch(`${BASE}/api/settings/logo`, { credentials: "include" });
    if (!res.ok) return null;
    const data = await res.json() as { logo: string | null };
    return data.logo ?? null;
  } catch {
    return null;
  }
}

async function uploadLogo(base64: string): Promise<void> {
  const res = await fetch(`${BASE}/api/settings/logo`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ logo: base64 }),
  });
  if (!res.ok) {
    const err = await res.json() as { error: string };
    throw new Error(err.error ?? "Erro ao enviar logo");
  }
}

async function deleteLogo(): Promise<void> {
  const res = await fetch(`${BASE}/api/settings/logo`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!res.ok) throw new Error("Erro ao remover logo");
}

async function fetchContact(): Promise<{ email: string; whatsapp: string }> {
  try {
    const res = await fetch(`${BASE}/api/settings/contact`, { credentials: "include" });
    if (!res.ok) return { email: "", whatsapp: "" };
    return await res.json() as { email: string; whatsapp: string };
  } catch {
    return { email: "", whatsapp: "" };
  }
}

async function saveContact(email: string, whatsapp: string): Promise<void> {
  const res = await fetch(`${BASE}/api/settings/contact`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, whatsapp }),
  });
  if (!res.ok) {
    const err = await res.json() as { error: string };
    throw new Error(err.error ?? "Erro ao salvar contato");
  }
}

export default function AdminConfig() {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [currentLogo, setCurrentLogo] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [logoLoading, setLogoLoading] = useState(false);

  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [contactLoading, setContactLoading] = useState(false);

  useEffect(() => {
    fetchLogo().then(setCurrentLogo);
    fetchContact().then(c => { setEmail(c.email); setWhatsapp(c.whatsapp); });
  }, []);

  function handleFile(file: File) {
    if (!file.type.startsWith("image/")) {
      toast({ title: "Envie um arquivo de imagem (PNG, JPG, SVG...)", variant: "destructive" });
      return;
    }
    const reader = new FileReader();
    reader.onload = e => setPreview(e.target?.result as string);
    reader.readAsDataURL(file);
  }

  async function handleSaveLogo() {
    if (!preview) return;
    setLogoLoading(true);
    try {
      await uploadLogo(preview);
      setCurrentLogo(preview);
      setPreview(null);
      toast({ title: "Logo atualizado com sucesso!" });
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : "Erro ao salvar logo", variant: "destructive" });
    } finally {
      setLogoLoading(false);
    }
  }

  async function handleDeleteLogo() {
    setLogoLoading(true);
    try {
      await deleteLogo();
      setCurrentLogo(null);
      setPreview(null);
      toast({ title: "Logo removido. O padrão do sistema será usado." });
    } catch {
      toast({ title: "Erro ao remover logo", variant: "destructive" });
    } finally {
      setLogoLoading(false);
    }
  }

  async function handleSaveContact() {
    if (!email.trim() && !whatsapp.trim()) {
      toast({ title: "Informe ao menos e-mail ou WhatsApp", variant: "destructive" });
      return;
    }
    setContactLoading(true);
    try {
      await saveContact(email.trim(), whatsapp.trim());
      toast({ title: "Contato da capa atualizado com sucesso!" });
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : "Erro ao salvar", variant: "destructive" });
    } finally {
      setContactLoading(false);
    }
  }

  return (
    <AppLayout title="Configurações">
      <div className="max-w-2xl space-y-6">

        {/* ── Logo ─────────────────────────────────────────────────────── */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Logo do Sistema</CardTitle>
            <p className="text-xs text-muted-foreground">
              Este logo aparece na barra lateral e na tela de login. Formatos suportados: PNG, JPG, SVG, WebP.
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Logo atual</p>
              {currentLogo ? (
                <div className="flex items-center gap-4">
                  <div className="rounded-lg border border-border bg-muted/30 p-4 flex items-center justify-center h-20 w-40">
                    <img src={currentLogo} alt="Logo atual" className="max-h-12 max-w-full object-contain" />
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/5"
                    onClick={handleDeleteLogo}
                    disabled={logoLoading}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remover logo
                  </Button>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-border bg-muted/20 p-6 flex flex-col items-center gap-2 text-center">
                  <ImageIcon className="h-8 w-8 text-muted-foreground/30" />
                  <p className="text-xs text-muted-foreground">Nenhum logo personalizado. Usando padrão do sistema.</p>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Enviar novo logo</p>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }}
              />
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                Escolher arquivo
              </Button>

              {preview && (
                <div className="space-y-3">
                  <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 flex items-center gap-4">
                    <div className="rounded border border-border bg-white p-2 flex items-center justify-center h-16 w-32">
                      <img src={preview} alt="Preview" className="max-h-10 max-w-full object-contain" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-primary">Pré-visualização do novo logo</p>
                      <p className="text-xs text-muted-foreground mt-0.5">Clique em "Salvar logo" para confirmar.</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={handleSaveLogo} disabled={logoLoading}>
                      {logoLoading ? "Salvando..." : "Salvar logo"}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setPreview(null)}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* ── Contato da Capa ──────────────────────────────────────────── */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Contato da Capa (Landing Page)</CardTitle>
            <p className="text-xs text-muted-foreground">
              E-mail e WhatsApp exibidos nos botões da página inicial pública. O número do WhatsApp deve conter DDI + DDD (ex: 5511977293938).
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="contact-email" className="text-xs font-medium flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                E-mail
              </Label>
              <Input
                id="contact-email"
                type="email"
                placeholder="contato@empresa.com.br"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="h-9 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="contact-whatsapp" className="text-xs font-medium flex items-center gap-1.5">
                <MessageCircle className="h-3.5 w-3.5 text-muted-foreground" />
                WhatsApp (somente números, com DDI+DDD)
              </Label>
              <Input
                id="contact-whatsapp"
                type="tel"
                placeholder="5511977293938"
                value={whatsapp}
                onChange={e => setWhatsapp(e.target.value.replace(/\D/g, ""))}
                className="h-9 text-sm font-mono"
              />
              {whatsapp.length > 0 && (
                <p className="text-[11px] text-muted-foreground">
                  Link: wa.me/{whatsapp}
                </p>
              )}
            </div>

            <Button size="sm" className="gap-1.5 mt-1" onClick={handleSaveContact} disabled={contactLoading}>
              <Save className="h-3.5 w-3.5" />
              {contactLoading ? "Salvando..." : "Salvar contato"}
            </Button>
          </CardContent>
        </Card>

      </div>
    </AppLayout>
  );
}
