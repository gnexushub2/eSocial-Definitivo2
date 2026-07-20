import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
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
  Scale,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";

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
          isActive
            ? "bg-amber-500/15 text-amber-400 border border-amber-500/20"
            : "text-sidebar-foreground/60 hover:bg-white/5 hover:text-sidebar-foreground/90"
        )}
      >
        <Icon className="h-4 w-4 shrink-0" />
        {item.label}
      </Link>
    );
  };

  return (
    <aside className="fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-sidebar border-r border-sidebar-border">
      {/* Logo area */}
      <div className="flex h-16 items-center gap-3 px-4 border-b border-sidebar-border">
        <div
          className="h-8 w-8 rounded flex items-center justify-center flex-shrink-0"
          style={{ background: "hsl(38,75%,45%)" }}
        >
          <Scale className="h-4 w-4 text-white" />
        </div>
        <div className="min-w-0">
          <p className="text-sidebar-foreground text-xs font-bold leading-none truncate">Peixoto e Cury</p>
          <p className="text-sidebar-foreground/40 text-[10px] leading-none mt-0.5">Advogados</p>
        </div>
      </div>

      <nav className="flex-1 py-4 px-3 space-y-0.5 overflow-y-auto">
        {mainNavItems.map(renderItem)}

        {/* Nova Transmissão button */}
        {["admin", "colaborador"].includes(role) && (
          <Link
            href="/nova-transmissao"
            className={cn(
              "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-semibold transition-colors mt-3",
              location.startsWith("/nova-transmissao")
                ? "opacity-90"
                : "hover:opacity-90"
            )}
            style={{ background: "hsl(38,75%,45%)", color: "#fff" }}
          >
            <PlusCircle className="h-4 w-4 shrink-0" />
            Nova Transmissão
          </Link>
        )}

        {/* Admin section */}
        {role === "admin" && (
          <>
            <div className="pt-4 pb-1 px-1">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-sidebar-foreground/30">Administração</p>
            </div>
            {adminNavItems.map(renderItem)}
          </>
        )}
      </nav>

      {/* User info + logout */}
      <div className="px-3 pb-4 space-y-2 border-t border-sidebar-border pt-3">
        <div className="rounded-md bg-white/4 px-3 py-2">
          <p className="text-[10px] font-medium text-sidebar-foreground/40 mb-1 uppercase tracking-wider">Ambiente</p>
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400"></span>
            <p className="text-xs text-sidebar-foreground/60">Homologação</p>
          </div>
        </div>
        {user && (
          <div className="flex items-center gap-2 px-1">
            <div
              className="h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
              style={{ background: "hsl(38,75%,45%)" }}
            >
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-sidebar-foreground/80 truncate">{user.name}</p>
              <p className="text-[10px] text-sidebar-foreground/40 truncate">
                {user.role === "admin" ? "Administrador" : user.role === "empresa" ? "Empresa" : "Colaborador"}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-sidebar-foreground/40 hover:text-sidebar-foreground shrink-0"
              title="Sair"
              onClick={logout}
            >
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
}
