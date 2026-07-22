import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import NotFound from "@/pages/not-found";
import Dashboard from "@/pages/Dashboard";
import Clientes from "@/pages/Clientes";
import Funcionarios from "@/pages/Funcionarios";
import FuncionarioDetail from "@/pages/FuncionarioDetail";
import Transmissoes from "@/pages/Transmissoes";
import TransmissaoDetail from "@/pages/TransmissaoDetail";
import Certificados from "@/pages/Certificados";
import NovaTransmissao from "@/pages/NovaTransmissao";
import Formularios from "@/pages/Formularios";
import Formulario from "@/pages/Formulario";
import FormularioDetail from "@/pages/FormularioDetail";
import Usuarios from "@/pages/Usuarios";
import Login from "@/pages/Login";
import EmpresaFormulario from "@/pages/EmpresaFormulario";
import AdminClientes from "@/pages/AdminClientes";
import AdminEscritorios from "@/pages/AdminEscritorios";
import EscritorioView from "@/pages/EscritorioView";
import AdminConfig from "@/pages/AdminConfig";
import Relatorio from "@/pages/Relatorio";
import AlterarSenha from "@/pages/AlterarSenha";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

function AppRouter() {
  const { user, loading } = useAuth();
  const [location] = useLocation();

  // Public routes — accessible without login
  if (location.startsWith("/alterar-senha/")) {
    return (
      <Switch>
        <Route path="/alterar-senha/:token" component={AlterarSenha} />
      </Switch>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-sm text-muted-foreground">Carregando...</div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  // Empresa users: only see the form filling interface
  if (user.role === "empresa") {
    return <EmpresaFormulario />;
  }

  // Escritório users: only see transmissions
  if (user.role === "escritorio") {
    return <EscritorioView />;
  }

  // Admin and Colaborador: full app
  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/clientes" component={Clientes} />
      <Route path="/clientes/:nome" component={Funcionarios} />
      <Route path="/funcionarios/:id" component={FuncionarioDetail} />
      <Route path="/formularios" component={Formularios} />
      <Route path="/formularios/novo" component={() => <Formulario />} />
      <Route path="/formularios/:id" component={FormularioDetail} />
      <Route path="/transmissoes" component={Transmissoes} />
      <Route path="/transmissoes/:id" component={TransmissaoDetail} />
      <Route path="/certificados" component={Certificados} />
      <Route path="/nova-transmissao" component={NovaTransmissao} />
      <Route path="/relatorio" component={Relatorio} />
      {user.role === "admin" && <Route path="/usuarios" component={Usuarios} />}
      {user.role === "admin" && <Route path="/admin/clientes" component={AdminClientes} />}
      {user.role === "admin" && <Route path="/admin/escritorios" component={AdminEscritorios} />}
      {user.role === "admin" && <Route path="/admin/config" component={AdminConfig} />}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <AppRouter />
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
