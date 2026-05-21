import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import gnexusLogoDark from "@assets/e74455fc-e940-4e33-8633-cd0afff8bb2b_1779237841881.jpg";
import {
  LayoutDashboard,
  Building2,
  Send,
  ShieldCheck,
  PlusCircle,
  ClipboardList,
  Users,
  LogOut,
  Briefcase,
  Settings,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const mainNavItems = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, roles: ["admin", "colaborador"] },
  { href: "/clientes", label: "Clientes", icon: Building2, roles: ["admin", "colaborador"] },
  { href: "/formularios", label: "Formulários", icon: ClipboardList, roles: ["admin", "colaborador"] },
  { href: "/transmissoes", label: "Transmissões", icon: Send, roles: ["admin", "colaborador"] },
  { href: "/certificados", label: "Certificados", icon: ShieldCheck, roles: ["admin", "colaborador"] },
];

const adminNavItems = [
  { href: "/usuarios", label: "Usuários", icon: Users, roles: ["admin"] },
  { href: "/admin/clientes", label: "Ger. Clientes", icon: Building2, roles: ["admin"] },
  { href: "/admin/escritorios", label: "Escritórios", icon: Briefcase, roles: ["admin"] },
  { href: "/admin/config", label: "Configurações", icon: Settings, roles: ["admin"] },
];

export default function Sidebar() {
  const [location] = useLocation();
  const { user, logout } = useAuth();
  const [customLogo, setCustomLogo] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${BASE}/api/settings/logo`, { credentials: "include" })
      .then(r => r.ok ? r.json() : null)
      .then((data: { logo: string | null } | null) => { if (data?.logo) setCustomLogo(data.logo); })
      .catch(() => {});
  }, []);

  const role = user?.role ?? "colaborador";

  const renderItem = (item: { href: string; label: string; icon: React.FC<React.SVGProps<SVGSVGElement>>; roles: string[]; highlight?: boolean }) => {
    if (!item.roles.includes(role)) return null;
    const Icon = item.icon;
    const isActive = item.href === "/"
      ? location === "/"
      : location.startsWith(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
          item.highlight
            ? "bg-primary text-primary-foreground hover:bg-primary/90 mt-2"
            : isActive
            ? "bg-sidebar-accent text-sidebar-accent-foreground"
            : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        )}
      >
        <Icon className="h-4 w-4 shrink-0" />
        {item.label}
      </Link>
    );
  };

  return (
    <aside className="fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-sidebar border-r border-sidebar-border">
      <div className="flex h-20 items-center justify-center px-3 border-b border-sidebar-border">
        {customLogo ? (
          <img src={customLogo} alt="Logo" className="h-12 w-auto object-contain" />
        ) : (
          <img
            src={gnexusLogoDark}
            alt="GNexus Solution"
            className="h-12 w-auto object-contain"
            style={{ mixBlendMode: "screen" }}
          />
        )}
      </div>

      <nav className="flex-1 py-4 px-3 space-y-0.5 overflow-y-auto">
        {mainNavItems.map(renderItem)}

        {/* Nova Transmissão button */}
        {["admin", "colaborador"].includes(role) && (
          <Link
            href="/nova-transmissao"
            className={cn(
              "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors mt-2",
              location.startsWith("/nova-transmissao")
                ? "bg-primary/90 text-primary-foreground"
                : "bg-primary text-primary-foreground hover:bg-primary/90"
            )}
          >
            <PlusCircle className="h-4 w-4 shrink-0" />
            Nova Transmissão
          </Link>
        )}

        {/* Admin section */}
        {role === "admin" && (
          <>
            <div className="pt-3 pb-1 px-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/40">Administração</p>
            </div>
            {adminNavItems.map(renderItem)}
          </>
        )}
      </nav>

      {/* User info + logout */}
      <div className="px-3 pb-4 space-y-2">
        <div className="rounded-md bg-sidebar-accent/50 px-3 py-2.5">
          <p className="text-xs font-medium text-sidebar-foreground/60 mb-1">Ambiente</p>
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400"></span>
            <p className="text-xs text-sidebar-foreground/80">Homologação</p>
          </div>
        </div>
        {user && (
          <div className="flex items-center gap-2 px-1">
            <div className="h-7 w-7 rounded-full bg-sidebar-accent flex items-center justify-center text-xs font-bold text-sidebar-foreground/80 shrink-0">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-sidebar-foreground/80 truncate">{user.name}</p>
              <p className="text-xs text-sidebar-foreground/50 truncate">
                {user.role === "admin" ? "Administrador" : user.role === "empresa" ? "Empresa" : "Colaborador"}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-sidebar-foreground/50 hover:text-sidebar-foreground shrink-0"
              title="Sair"
              onClick={logout}
            >
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
        <p className="text-[10px] text-sidebar-foreground/25 text-center pt-1">GNexus Solution</p>
      </div>
    </aside>
  );
}
