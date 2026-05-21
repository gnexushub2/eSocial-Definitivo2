import { useState, useRef, useEffect } from "react";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Upload, Trash2, ImageIcon } from "lucide-react";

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

export default function AdminConfig() {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [currentLogo, setCurrentLogo] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchLogo().then(setCurrentLogo);
  }, []);

  function handleFile(file: File) {
    if (!file.type.startsWith("image/")) {
      toast({ title: "Envie um arquivo de imagem (PNG, JPG, SVG...)", variant: "destructive" });
      return;
    }
    const reader = new FileReader();
    reader.onload = e => {
      const base64 = e.target?.result as string;
      setPreview(base64);
    };
    reader.readAsDataURL(file);
  }

  async function handleSave() {
    if (!preview) return;
    setLoading(true);
    try {
      await uploadLogo(preview);
      setCurrentLogo(preview);
      setPreview(null);
      toast({ title: "Logo atualizado com sucesso!" });
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : "Erro ao salvar logo", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    setLoading(true);
    try {
      await deleteLogo();
      setCurrentLogo(null);
      setPreview(null);
      toast({ title: "Logo removido. O padrão do sistema será usado." });
    } catch {
      toast({ title: "Erro ao remover logo", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppLayout title="Configurações">
      <div className="max-w-2xl space-y-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Logo do Sistema</CardTitle>
            <p className="text-xs text-muted-foreground">
              Este logo aparece na barra lateral e na tela de login. Formatos suportados: PNG, JPG, SVG, WebP.
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Current logo */}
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
                    onClick={handleDelete}
                    disabled={loading}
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

            {/* Upload new */}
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
                    <Button size="sm" onClick={handleSave} disabled={loading}>
                      {loading ? "Salvando..." : "Salvar logo"}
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
      </div>
    </AppLayout>
  );
}
