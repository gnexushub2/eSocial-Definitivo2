import { useState, useRef } from "react";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  useListCertificates,
  getListCertificatesQueryKey,
  useUploadCertificate,
  useDeleteCertificate,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, Trash2, Upload, Plus, X, FlaskConical } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export default function Certificados() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", cnpj: "", password: "", pfxBase64: "" });
  const [fileName, setFileName] = useState("");
  const [generatingTest, setGeneratingTest] = useState(false);

  async function handleGenerateTest() {
    setGeneratingTest(true);
    try {
      const res = await fetch("/api/certificates/generate-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: string }).error ?? "Erro ao gerar certificado");
      }
      const data = await res.json() as { name: string; password: string };
      await qc.invalidateQueries({ queryKey: getListCertificatesQueryKey() });
      toast({
        title: "Certificado de teste gerado",
        description: `"${data.name}" — senha: ${data.password}`,
      });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Erro ao gerar certificado",
        variant: "destructive",
      });
    } finally {
      setGeneratingTest(false);
    }
  }

  const { data: certs, isLoading } = useListCertificates({
    query: { queryKey: getListCertificatesQueryKey() },
  });

  const upload = useUploadCertificate({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListCertificatesQueryKey() });
        toast({ title: "Certificado enviado com sucesso" });
        setOpen(false);
        setForm({ name: "", cnpj: "", password: "", pfxBase64: "" });
        setFileName("");
      },
      onError: () => toast({ title: "Erro ao enviar certificado", variant: "destructive" }),
    },
  });

  const deleteCert = useDeleteCertificate({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListCertificatesQueryKey() });
        toast({ title: "Certificado removido" });
      },
      onError: () => toast({ title: "Erro ao remover certificado", variant: "destructive" }),
    },
  });

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string).split(",")[1];
      setForm((f) => ({ ...f, pfxBase64: base64 }));
    };
    reader.readAsDataURL(file);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.pfxBase64) {
      toast({ title: "Selecione um arquivo .pfx", variant: "destructive" });
      return;
    }
    upload.mutate({ data: form });
  }

  return (
    <AppLayout
      title="Certificados Digitais"
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleGenerateTest}
            disabled={generatingTest}
            data-testid="button-generate-test-cert"
          >
            <FlaskConical className="h-4 w-4 mr-2" />
            {generatingTest ? "Gerando..." : "Gerar Certificado de Teste"}
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-add-certificate">
                <Plus className="h-4 w-4 mr-2" />
                Adicionar Certificado
              </Button>
            </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Novo Certificado A1</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 mt-2">
              <div className="space-y-1.5">
                <Label htmlFor="cert-name">Nome do certificado</Label>
                <Input
                  id="cert-name"
                  data-testid="input-cert-name"
                  placeholder="Ex: Certificado Empresa XYZ"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cert-cnpj">CNPJ do certificado</Label>
                <Input
                  id="cert-cnpj"
                  data-testid="input-cert-cnpj"
                  placeholder="00.000.000/0000-00"
                  value={form.cnpj}
                  onChange={(e) => setForm((f) => ({ ...f, cnpj: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Arquivo .pfx</Label>
                <div
                  className="border-2 border-dashed border-border rounded-md p-4 text-center cursor-pointer hover:border-primary transition-colors"
                  onClick={() => fileRef.current?.click()}
                >
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".pfx,.p12"
                    className="hidden"
                    onChange={handleFile}
                    data-testid="input-pfx-file"
                  />
                  {fileName ? (
                    <div className="flex items-center justify-center gap-2 text-sm">
                      <ShieldCheck className="h-4 w-4 text-primary" />
                      <span className="text-foreground font-medium">{fileName}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFileName("");
                          setForm((f) => ({ ...f, pfxBase64: "" }));
                          if (fileRef.current) fileRef.current.value = "";
                        }}
                      >
                        <X className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <Upload className="h-6 w-6 text-muted-foreground mx-auto" />
                      <p className="text-sm text-muted-foreground">Clique para selecionar o arquivo .pfx</p>
                    </div>
                  )}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cert-password">Senha do certificado</Label>
                <Input
                  id="cert-password"
                  data-testid="input-cert-password"
                  type="password"
                  placeholder="Senha do arquivo .pfx"
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={upload.isPending} data-testid="button-submit-certificate">
                {upload.isPending ? "Enviando..." : "Salvar Certificado"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
        </div>
      }
    >
      {isLoading ? (
        <div className="text-sm text-muted-foreground">Carregando...</div>
      ) : !certs || certs.length === 0 ? (
        <Card className="border-dashed border-2 border-border">
          <CardContent className="flex flex-col items-center justify-center py-16 gap-3">
            <ShieldCheck className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">Nenhum certificado cadastrado</p>
            <p className="text-xs text-muted-foreground/70">Adicione um certificado A1 (.pfx) para transmitir eventos</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {certs.map((cert) => (
            <Card key={cert.id} className="border-border" data-testid={`card-certificate-${cert.id}`}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <div className="p-1.5 rounded-md bg-primary/10 shrink-0">
                      <ShieldCheck className="h-4 w-4 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <CardTitle className="text-sm font-semibold truncate">{cert.name}</CardTitle>
                      {cert.name.startsWith("Certificado de Teste") && (
                        <Badge variant="secondary" className="text-[10px] h-4 mt-0.5">TESTE</Badge>
                      )}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                    onClick={() => deleteCert.mutate({ id: cert.id })}
                    data-testid={`button-delete-certificate-${cert.id}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">CNPJ</span>
                  <span className="font-mono">{cert.cnpj}</span>
                </div>
                {cert.validUntil && (
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Validade</span>
                    <span>{new Date(cert.validUntil).toLocaleDateString("pt-BR")}</span>
                  </div>
                )}
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Adicionado</span>
                  <span>{new Date(cert.createdAt).toLocaleDateString("pt-BR")}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
