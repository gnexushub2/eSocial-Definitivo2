import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import Formulario from "./Formulario";

export default function EmpresaFormulario() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-background">
      {/* Simple header for empresa users */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-background/95 backdrop-blur px-6">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
            {user?.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="text-sm font-medium">{user?.name}</p>
            {user?.cliente && <p className="text-xs text-muted-foreground">{user.cliente}</p>}
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={logout}>Sair</Button>
      </header>
      <main className="p-6">
        <Formulario />
      </main>
    </div>
  );
}
