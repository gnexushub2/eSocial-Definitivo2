import { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { KeyRound, CheckCircle2, XCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import logoLight from "@assets/peixotoecury-logo-light.png";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type PageState = "loading" | "valid" | "invalid" | "success" | "submitting";

export default function AlterarSenha() {
  const { token } = useParams<{ token: string }>();
  const [, navigate] = useLocation();
  const [state, setState] = useState<PageState>("loading");
  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) { setState("invalid"); return; }
    fetch(`${BASE}/api/auth/reset-password/${token}`)
      .then(async r => {
        if (!r.ok) throw new Error();
        const data = await r.json() as { name: string; username: string };
        setUserName(data.name);
        setState("valid");
      })
      .catch(() => setState("invalid"));
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 6) { setError("A senha deve ter pelo menos 6 caracteres."); return; }
    if (password !== confirm) { setError("As senhas não coincidem."); return; }
    setState("submitting");
    try {
      const res = await fetch(`${BASE}/api/auth/reset-password/${token ?? ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const d = await res.json() as { error: string };
        setError(d.error ?? "Erro ao alterar senha.");
        setState("valid");
        return;
      }
      setState("success");
    } catch {
      setError("Erro de conexão. Tente novamente.");
      setState("valid");
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Left panel */}
      <div
        className="hidden lg:flex lg:w-2/5 flex-col justify-between p-12"
        style={{ background: "linear-gradient(160deg, #0A2540 0%, #0d3a5c 100%)" }}
      >
        <img src={logoLight} alt="Peixoto & Cury" className="h-10 w-auto object-contain" />
        <div className="space-y-4">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-white/40">Portal de Gestão</p>
          <h2 className="text-4xl font-bold text-white leading-tight">Alteração<br />de Senha</h2>
          <p className="text-sm text-white/50">
            Crie uma nova senha segura para acessar o sistema eSocial S-2500/S-2501.
          </p>
        </div>
        <p className="text-xs text-white/20">© 2026 Peixoto & Cury Advogados. Todos os direitos reservados.</p>
      </div>

      {/* Right panel */}
      <div className="flex flex-1 items-center justify-center p-8 bg-slate-50">
        <div className="w-full max-w-sm">

          {/* Loading */}
          {state === "loading" && (
            <div className="flex flex-col items-center gap-4 text-center">
              <Loader2 className="h-10 w-10 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">Verificando link…</p>
            </div>
          )}

          {/* Invalid token */}
          {state === "invalid" && (
            <Card>
              <CardContent className="pt-8 pb-6 flex flex-col items-center gap-4 text-center">
                <XCircle className="h-12 w-12 text-destructive" />
                <div>
                  <h2 className="font-semibold text-lg">Link inválido ou expirado</h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    Este link de alteração de senha não é mais válido.<br />
                    Solicite um novo link ao administrador do sistema.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Success */}
          {state === "success" && (
            <Card>
              <CardContent className="pt-8 pb-6 flex flex-col items-center gap-4 text-center">
                <CheckCircle2 className="h-12 w-12 text-emerald-600" />
                <div>
                  <h2 className="font-semibold text-lg">Senha alterada com sucesso!</h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    Sua nova senha foi salva. Você já pode fazer login.
                  </p>
                </div>
                <Button className="mt-2 w-full" onClick={() => navigate("/")}>
                  Ir para o login
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Form */}
          {(state === "valid" || state === "submitting") && (
            <Card>
              <CardHeader className="pb-4">
                <div className="flex items-center gap-3 mb-2">
                  <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                    <KeyRound className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Nova senha</CardTitle>
                    <CardDescription className="text-xs">{userName}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="pwd">Nova senha</Label>
                    <div className="relative">
                      <Input
                        id="pwd"
                        type={showPwd ? "text" : "password"}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        autoComplete="new-password"
                        required
                        minLength={6}
                        className="pr-10"
                      />
                      <button
                        type="button"
                        className="absolute inset-y-0 right-0 px-3 text-muted-foreground hover:text-foreground"
                        onClick={() => setShowPwd(v => !v)}
                        tabIndex={-1}
                      >
                        {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="confirm">Confirmar senha</Label>
                    <Input
                      id="confirm"
                      type={showPwd ? "text" : "password"}
                      value={confirm}
                      onChange={e => setConfirm(e.target.value)}
                      placeholder="Repita a senha"
                      autoComplete="new-password"
                      required
                    />
                  </div>

                  {error && (
                    <p className="text-sm text-destructive">{error}</p>
                  )}

                  {/* Strength indicator */}
                  {password.length > 0 && (
                    <div className="space-y-1">
                      <div className="flex gap-1">
                        {[1, 2, 3, 4].map(i => (
                          <div
                            key={i}
                            className="h-1 flex-1 rounded-full transition-colors"
                            style={{
                              background: password.length >= i * 3
                                ? i <= 1 ? "#ef4444" : i <= 2 ? "#f97316" : i <= 3 ? "#eab308" : "#22c55e"
                                : "#e5e7eb",
                            }}
                          />
                        ))}
                      </div>
                      <p className="text-[10px] text-muted-foreground">
                        {password.length < 3 ? "Muito curta" : password.length < 6 ? "Fraca" : password.length < 9 ? "Boa" : "Forte"}
                      </p>
                    </div>
                  )}

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={state === "submitting"}
                  >
                    {state === "submitting" ? (
                      <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Salvando…</>
                    ) : (
                      "Salvar nova senha"
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
