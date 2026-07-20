import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock, User, Eye, EyeOff, Scale } from "lucide-react";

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
    <div
      className="min-h-screen flex"
      style={{ background: "linear-gradient(135deg, hsl(220,45%,8%) 0%, hsl(220,38%,12%) 100%)" }}
    >
      {/* Left panel — branding */}
      <div className="hidden lg:flex flex-col justify-between w-1/2 p-12 border-r border-white/5">
        <div className="flex items-center gap-3">
          <div
            className="h-10 w-10 rounded flex items-center justify-center"
            style={{ background: "hsl(38,75%,45%)" }}
          >
            <Scale className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-white font-bold text-sm leading-none">Peixoto e Cury</p>
            <p className="text-white/40 text-xs leading-none mt-0.5">Advogados</p>
          </div>
        </div>

        <div>
          <blockquote className="text-white/60 text-lg font-light leading-relaxed mb-8 max-w-xs">
            "A conformidade tributária é o caminho mais seguro para o êxito nas causas trabalhistas."
          </blockquote>
          <div className="space-y-3">
            {[
              "Escrituração eSocial S-2500 e S-2501",
              "Gestão completa de transmissões",
              "Certificados digitais integrados",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2.5">
                <div
                  className="h-1.5 w-1.5 rounded-full flex-shrink-0"
                  style={{ background: "hsl(38,75%,45%)" }}
                />
                <p className="text-white/50 text-sm">{item}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="text-white/20 text-xs">
          © {new Date().getFullYear()} Peixoto e Cury Advogados. Sistema eSocial S-2500/S-2501.
        </p>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-3 mb-10 justify-center">
            <div
              className="h-10 w-10 rounded flex items-center justify-center"
              style={{ background: "hsl(38,75%,45%)" }}
            >
              <Scale className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-white font-bold text-sm leading-none">Peixoto e Cury</p>
              <p className="text-white/40 text-xs leading-none mt-0.5">Advogados</p>
            </div>
          </div>

          <div className="mb-8">
            <h1 className="text-white text-2xl font-semibold mb-1">Acesso ao portal</h1>
            <p className="text-white/40 text-sm">Informe suas credenciais para continuar</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username" className="text-white/60 text-xs uppercase tracking-wider font-medium">
                Usuário
              </Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
                <Input
                  id="username"
                  autoFocus
                  autoComplete="username"
                  placeholder="Nome de usuário"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="pl-9 bg-white/5 border-white/10 text-white placeholder:text-white/20 focus-visible:ring-amber-500/50 focus-visible:border-amber-500/50"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-white/60 text-xs uppercase tracking-wider font-medium">
                Senha
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
                <Input
                  id="password"
                  type={showPwd ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9 pr-10 bg-white/5 border-white/10 text-white placeholder:text-white/20 focus-visible:ring-amber-500/50 focus-visible:border-amber-500/50"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60 transition-colors"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-md bg-red-500/10 border border-red-500/20 px-3 py-2 text-sm text-red-400">
                {error}
              </div>
            )}

            <Button
              type="submit"
              className="w-full mt-2 font-semibold"
              style={{ background: "hsl(38,75%,45%)", color: "#fff" }}
              disabled={loading}
            >
              {loading ? "Entrando..." : "Entrar"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
