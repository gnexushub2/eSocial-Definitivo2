import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useLocation } from "wouter";
import logoLight from "@assets/peixotoecury-logo-light.png";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock, User, Eye, EyeOff } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const [, navigate] = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(username, password);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Credenciais inválidas");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex" style={{ background: "#003B5C" }}>

      {/* Left — branding panel */}
      <div className="hidden lg:flex flex-col justify-between w-1/2 p-12"
        style={{ background: "linear-gradient(160deg, #003B5C 0%, #00274A 100%)", borderRight: "1px solid rgba(0,169,224,0.12)" }}
      >
        <div>
          <img src={logoLight} alt="Peixoto & Cury Advogados" className="h-14 w-auto object-contain" />
        </div>

        <div className="space-y-6">
          <div>
            <p className="text-white/40 text-xs uppercase tracking-widest font-semibold mb-3">Portal de Gestão</p>
            <h2 className="text-white text-3xl font-bold leading-snug mb-4" style={{ fontFamily: "'DM Sans', sans-serif" }}>
              eSocial<br />S-2500 e S-2501
            </h2>
            <p className="text-white/50 text-sm leading-relaxed max-w-xs">
              Escrituração, envio e acompanhamento de eventos trabalhistas com segurança e conformidade.
            </p>
          </div>
          <div className="space-y-2.5">
            {[
              "Gestão completa de transmissões",
              "Certificados digitais integrados",
              "Consulta de protocolos em tempo real",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2.5">
                <div className="h-1.5 w-1.5 rounded-full flex-shrink-0" style={{ background: "#00A9E0" }} />
                <p className="text-white/50 text-sm">{item}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="text-white/20 text-xs">
          © {new Date().getFullYear()} Peixoto & Cury Advogados. Todos os direitos reservados.
        </p>
      </div>

      {/* Right — login form */}
      <div className="flex-1 flex items-center justify-center p-8"
        style={{ background: "#f5f8fa" }}
      >
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="lg:hidden flex justify-center mb-10">
            <img
              src={logoLight}
              alt="Peixoto & Cury Advogados"
              className="h-12 w-auto object-contain"
              style={{ filter: "invert(1) brightness(0.2) sepia(1) hue-rotate(170deg)" }}
            />
          </div>

          <div className="mb-8">
            <h1 className="text-2xl font-bold mb-1" style={{ fontFamily: "'DM Sans', sans-serif", color: "#003B5C" }}>
              Acesso ao portal
            </h1>
            <p className="text-sm text-muted-foreground">Informe suas credenciais para continuar</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username" className="text-xs font-semibold uppercase tracking-wider" style={{ color: "#003B5C" }}>
                Usuário
              </Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="username"
                  autoFocus
                  autoComplete="username"
                  placeholder="Nome de usuário"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="pl-9 bg-white border-border"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs font-semibold uppercase tracking-wider" style={{ color: "#003B5C" }}>
                Senha
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPwd ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9 pr-10 bg-white border-border"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}

            <Button
              type="submit"
              className="w-full font-semibold mt-2"
              style={{ background: "#00A9E0", color: "#fff", borderRadius: "40px" }}
              disabled={loading}
            >
              {loading ? "Entrando..." : "Entrar"}
            </Button>
          </form>

          <p className="text-center text-xs text-muted-foreground mt-8">
            Peixoto &amp; Cury Advogados — eSocial S-2500/S-2501
          </p>
        </div>
      </div>
    </div>
  );
}
