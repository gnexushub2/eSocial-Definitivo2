import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import gnexusLogoDark from "@assets/e74455fc-e940-4e33-8633-cd0afff8bb2b_1779237841881.jpg";
import {
  FileSearch,
  FolderOpen,
  Calculator,
  FileText,
  Receipt,
  Building2,
  CheckSquare,
  BarChart3,
  Headphones,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Target,
  Users,
  Upload,
  FileEdit,
  Send,
  DollarSign,
  PackageCheck,
  Mail,
  MessageCircle,
  Globe,
  LogIn,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const SERVICES = [
  { icon: FileSearch, num: "01", title: "Análise do Processo", desc: "Análise completa do processo trabalhista e identificação dos fatos geradores." },
  { icon: FolderOpen, num: "02", title: "Retratada e Higienização", desc: "Separação e higienização das peças relevantes e tratamento das informações." },
  { icon: Calculator, num: "03", title: "Leitura do Cálculo", desc: "Leitura e validação dos cálculos homologados com detalhamento das verbas." },
  { icon: FileText, num: "04", title: "Escrituração S-2500 e S-2501", desc: "Escrituração completa dos eventos S-2500 e S-2501 no eSocial." },
  { icon: Receipt, num: "05", title: "Emissão de DARF", desc: "Emissão das DARFs decorrentes do evento S-2501 com total conferência." },
  { icon: Building2, num: "06", title: "Ajustes no eCAC", desc: "Conferência e ajustes no eCAC e DCTFWeb para garantir a consistência das informações." },
  { icon: CheckSquare, num: "07", title: "Conferência e Validações", desc: "Validações tributárias, previdenciárias e conferências finais antes da transmissão." },
  { icon: BarChart3, num: "08", title: "Relatórios Operacionais", desc: "Relatórios completos com memória de cálculo, comprovantes e detalhamento das ações." },
  { icon: Headphones, num: "09", title: "Suporte Pós Transmissão", desc: "Suporte técnico após o envio para acompanhamento e solução de eventuais inconsistências." },
  { icon: ShieldCheck, num: "10", title: "Segurança e Conformidade", desc: "Processos executados com sigilo, segurança e total conformidade com a legislação." },
];

const BENEFITS = [
  { icon: Clock, title: "Redução de Tempo", desc: "Mais agilidade e produtividade para sua equipe." },
  { icon: AlertTriangle, title: "Menos Riscos", desc: "Redução de inconsistências e autuações no eSocial e DCTFWeb." },
  { icon: Target, title: "Foco no Essencial", desc: "Terceirize a operação e foque no que realmente importa." },
  { icon: Users, title: "Especialistas", desc: "Equipe experiente em eventos trabalhistas no eSocial." },
];

const STEPS = [
  { icon: Upload, num: "1", title: "Envio dos Documentos", desc: "Você envia a íntegra atualizada do processo e documentos necessários." },
  { icon: FileSearch, num: "2", title: "Análise e Tratamento", desc: "Análise do processo, extração de peças e higienização das informações." },
  { icon: FileEdit, num: "3", title: "Escrituração e Envio", desc: "Escrituração dos eventos S-2500 e S-2501 e transmissão no eSocial." },
  { icon: DollarSign, num: "4", title: "DARF e Ajustes", desc: "Emissão de DARF, ajustes no eCAC e validações necessárias." },
  { icon: PackageCheck, num: "5", title: "Relatórios e Entrega", desc: "Entrega de relatórios, comprovantes e acompanhamento pós envio." },
];

const DEFAULT_CONTACT = { email: "gnexusolution@outlook.com", whatsapp: "5511977293938" };

function formatWhatsapp(raw: string) {
  const d = raw.replace(/\D/g, "");
  if (d.length === 13) return `(${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}`;
  if (d.length === 12) return `(${d.slice(2, 4)}) ${d.slice(4, 8)}-${d.slice(8)}`;
  return d;
}

export default function LandingPage() {
  const [, navigate] = useLocation();
  const [contact, setContact] = useState(DEFAULT_CONTACT);

  useEffect(() => {
    fetch(`${BASE}/api/settings/contact`)
      .then(r => r.ok ? r.json() : DEFAULT_CONTACT)
      .then((c: { email: string; whatsapp: string }) => setContact({ ...DEFAULT_CONTACT, ...c }))
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-white text-gray-900">

      {/* ── HERO ── */}
      <section
        className="relative"
        style={{ background: "linear-gradient(135deg, #0a1628 0%, #0f2040 60%, #1a1000 100%)" }}
      >
        <div className="max-w-5xl mx-auto px-6 py-16 flex flex-col md:flex-row items-center gap-10">
          {/* Text */}
          <div className="flex-1 text-center md:text-left">
            <p className="text-amber-400 font-semibold tracking-widest text-xs uppercase mb-3">
              Solução Completa Para
            </p>
            <h1 className="text-4xl md:text-5xl font-black text-white leading-tight mb-4">
              Eventos Trabalhistas<br />no <span className="text-amber-400">eSocial</span>
            </h1>
            <div className="inline-block bg-amber-400 text-gray-900 font-bold px-5 py-1.5 rounded-full text-lg mb-6">
              S-2500 E S-2501
            </div>
            <p className="text-gray-300 text-base mb-8 max-w-md mx-auto md:mx-0">
              Assessoria especializada em processos trabalhistas, com segurança, agilidade e total conformidade.
            </p>

            {/* CTA buttons */}
            <div className="flex flex-col sm:flex-row gap-3 justify-center md:justify-start">
              <a
                href={`https://wa.me/${contact.whatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 bg-green-500 hover:bg-green-600 text-white font-semibold px-6 py-3 rounded-lg transition-colors text-sm"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp: {formatWhatsapp(contact.whatsapp)}
              </a>
              <a
                href={`mailto:${contact.email}`}
                className="flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white font-semibold px-6 py-3 rounded-lg transition-colors text-sm border border-white/20"
              >
                <Mail className="h-4 w-4" />
                {contact.email}
              </a>
            </div>
          </div>

          {/* Logo + contact badge */}
          <div className="flex-shrink-0 flex flex-col items-center gap-5">
            <img
              src={gnexusLogoDark}
              alt="GNexus Solution"
              className="w-64 md:w-72 object-contain"
              style={{
                mixBlendMode: "screen",
                maskImage: "radial-gradient(ellipse 80% 70% at 50% 48%, black 35%, transparent 75%)",
                WebkitMaskImage: "radial-gradient(ellipse 80% 70% at 50% 48%, black 35%, transparent 75%)",
              }}
            />
            <div
              className="rounded-xl px-6 py-4 text-center border border-amber-400/30 w-full"
              style={{ background: "rgba(255,255,255,0.04)" }}
            >
              <p className="text-amber-400 text-xs uppercase tracking-widest font-semibold mb-1">Entre em Contato</p>
              <a
                href={`https://wa.me/${contact.whatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-white font-bold text-lg hover:text-green-400 transition-colors justify-center"
              >
                <MessageCircle className="h-5 w-5 text-green-400" />
                {formatWhatsapp(contact.whatsapp)}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ── INTRO BANNER ── */}
      <section className="bg-gray-50 border-b border-gray-200">
        <div className="max-w-5xl mx-auto px-6 py-8 flex items-center gap-4">
          <div className="flex-shrink-0 rounded-lg bg-blue-50 p-3 border border-blue-100">
            <img
              src="https://www.gov.br/esocial/pt-br/esocial_logo.svg"
              alt="eSocial"
              className="h-8 w-auto"
              onError={(e) => {
                const el = e.target as HTMLImageElement;
                el.style.display = "none";
              }}
            />
          </div>
          <p className="text-gray-700 text-base">
            Cuidamos de todo o processo trabalhista <strong>no eSocial</strong>,{" "}
            do início ao fim, para você ter <strong className="text-amber-600">tranquilidade e segurança</strong>.
          </p>
        </div>
      </section>

      {/* ── SERVICES ── */}
      <section className="py-16 bg-white">
        <div className="max-w-5xl mx-auto px-6">
          <h2
            className="text-center text-2xl font-black uppercase tracking-wide mb-10"
            style={{ color: "#0f2040" }}
          >
            Nossos Serviços
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {SERVICES.map(({ icon: Icon, num, title, desc }) => (
              <div
                key={num}
                className="flex gap-4 p-4 rounded-xl border border-gray-100 hover:border-amber-200 hover:shadow-sm transition-all"
              >
                <div className="flex-shrink-0 flex flex-col items-center gap-1">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center"
                    style={{ background: "#0f2040" }}
                  >
                    <Icon className="h-4 w-4 text-amber-400" />
                  </div>
                  <span className="text-xs font-bold text-amber-500">{num}</span>
                </div>
                <div>
                  <p className="font-bold text-sm text-gray-900 mb-1">{title}</p>
                  <p className="text-xs text-gray-500 leading-relaxed">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── BENEFITS ── */}
      <section className="py-14" style={{ background: "#0f2040" }}>
        <div className="max-w-5xl mx-auto px-6">
          <h2 className="text-center text-xl font-black uppercase tracking-wide text-amber-400 mb-10">
            Benefícios Para Sua Empresa/Escritório
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {BENEFITS.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="text-center">
                <div
                  className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-3"
                  style={{ background: "rgba(251,191,36,0.15)", border: "2px solid rgba(251,191,36,0.4)" }}
                >
                  <Icon className="h-6 w-6 text-amber-400" />
                </div>
                <p className="text-white font-bold text-sm mb-1">{title}</p>
                <p className="text-gray-400 text-xs leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section className="py-16 bg-gray-50">
        <div className="max-w-5xl mx-auto px-6">
          <h2
            className="text-center text-2xl font-black uppercase tracking-wide mb-12"
            style={{ color: "#0f2040" }}
          >
            Como Funciona
          </h2>
          <div className="flex flex-col md:flex-row items-start gap-4">
            {STEPS.map(({ icon: Icon, num, title, desc }, i) => (
              <div key={num} className="flex-1 flex flex-col items-center text-center relative">
                {/* connector line */}
                {i < STEPS.length - 1 && (
                  <div className="hidden md:block absolute right-0 top-7 w-1/2 border-t-2 border-dashed border-amber-300 z-0" />
                )}
                <div
                  className="w-14 h-14 rounded-full flex items-center justify-center mb-3 relative z-10 border-2 border-amber-400"
                  style={{ background: "#0f2040" }}
                >
                  <Icon className="h-6 w-6 text-amber-400" />
                </div>
                <span className="text-xs font-black text-amber-500 mb-1">{num}</span>
                <p className="font-bold text-sm text-gray-900 mb-1">{title}</p>
                <p className="text-xs text-gray-500 leading-relaxed px-2">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOOTER / CONTACT ── */}
      <footer style={{ background: "#0a1628" }} className="py-10">
        <div className="max-w-5xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-8">
          {/* Left: motto */}
          <div>
            <p className="text-amber-400 font-black text-lg leading-tight">
              Segurança. Experiência.<br />Conformidade.
            </p>
            <p className="text-gray-400 text-sm mt-1">Esse é o nosso compromisso.</p>
          </div>

          {/* Center: contact links */}
          <div className="flex flex-col gap-3">
            <a
              href="https://gnexussolution.com.br"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 text-gray-200 hover:text-amber-400 transition-colors text-sm"
            >
              <Globe className="h-4 w-4 text-amber-400 flex-shrink-0" />
              gnexussolution.com.br
            </a>
            <a
              href={`mailto:${contact.email}`}
              className="flex items-center gap-3 text-gray-200 hover:text-amber-400 transition-colors text-sm"
            >
              <Mail className="h-4 w-4 text-amber-400 flex-shrink-0" />
              {contact.email}
            </a>
            <a
              href={`https://wa.me/${contact.whatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 text-gray-200 hover:text-green-400 transition-colors text-sm"
            >
              <MessageCircle className="h-4 w-4 text-green-400 flex-shrink-0" />
              {formatWhatsapp(contact.whatsapp)}
            </a>
          </div>

          {/* Right: login CTA */}
          <Button
            variant="outline"
            onClick={() => navigate("/login")}
            className="border-amber-400 text-amber-400 hover:bg-amber-400 hover:text-gray-900 gap-2"
          >
            <LogIn className="h-4 w-4" />
            Acesso ao Sistema
          </Button>
        </div>

        {/* Copyright bar */}
        <div className="mt-8 pt-6 border-t border-white/10 text-center">
          <p className="text-gray-500 text-xs">
            © {new Date().getFullYear()} GNexus Solution. Todos os direitos reservados.
          </p>
        </div>
      </footer>
    </div>
  );
}
