import { useState, useEffect, useRef } from "react";
import { useIbgeEstados, useIbgeMunicipios } from "@/hooks/useIbgeMunicipios";
import { useLocation, Link } from "wouter";
import Papa from "papaparse";
import AppLayout from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { useCreateProcessForm, getListProcessFormsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Send, HelpCircle, Upload, FileSpreadsheet } from "lucide-react";
import { cn } from "@/lib/utils";

interface ClienteAdmin { id: number; nome: string; }
interface Escritorio { id: number; nome: string; clienteId: number; }

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
async function apiFetch(path: string) {
  const res = await fetch(`${BASE}${path}`, { credentials: "include" });
  if (!res.ok) return [];
  return res.json();
}

const STEP_LABELS = [
  "Escritório",
  "Identificação",
  "Trabalhador",
  "Vínculo",
  "Contrato",
  "Sucessão",
  "Múltiplos",
  "Finalização",
];

const REPERCUSSAO_OPTIONS = [
  "1 - Decisão com repercussão tributária e/ou FGTS com rendimentos informados em S-2501",
  "2 - Decisão sem repercussão tributária ou FGTS",
  "3 - Decisão com repercussão exclusiva para declaração de rendimentos para fins de Imposto de Renda com rendimentos informados em S-2501",
  "4 - Decisão com repercussão exclusiva para declaração de rendimentos para fins de Imposto de Renda com pagamento através de depósito judicial",
  "5 - Decisão com repercussão tributária e/ou FGTS com pagamento através de depósito judicial",
];

const MESES_ABREV = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

type CompetenciaValor = {
  // 4.4 — infoCPCalc / infoCPCalcDec
  baseCP: string;
  baseCPDecimoTerceiro: string;
  // 4.5 — infoBCFGTS
  preencherFGTS: boolean;
  baseFGTS: string;
  baseFGTSSefip: string;
  baseFGTSAnterior: string;
  // 4.6 — infoBCFGTSDec
  preencherFGTSDec: boolean;
  baseFGTSDec: string;
  baseFGTSDecSefip: string;
  baseFGTSDecAnterior: string;
};

const emptyCV = (): CompetenciaValor => ({
  baseCP: "", baseCPDecimoTerceiro: "",
  preencherFGTS: false, baseFGTS: "", baseFGTSSefip: "", baseFGTSAnterior: "",
  preencherFGTSDec: false, baseFGTSDec: "", baseFGTSDecSefip: "", baseFGTSDecAnterior: "",
});

type FormData = {
  cliente: string;
  escritorioInformante: string;
  // Etapa 1
  origemProcesso: string;
  numeroProcesso: string;
  temObservacoes: string;
  observacoes: string;
  dataDecisao: string;
  transitoJulgado: string;
  responsabilidadeSubsidiaria: string;
  tipoInscricaoResponsavel: string;
  numeroInscricaoResponsavel: string;
  codMunicipio: string;   // Código IBGE do município da vara (7 dígitos)
  uf: string;             // UF da vara (2 letras)
  vara: string;           // Identificação da vara
  // Etapa 2
  cpfTrabalhador: string;
  nomeTrabalhador: string;
  dataNascimento: string;
  possuiNisPis: string;
  nisPis: string;
  // Etapa 3
  reconhecimentoVinculo: string;
  matriculaExiste: string;
  matricula: string;
  categoriaEmpregado: string;
  tipoContrato: string;
  dataAdmissao: string;
  dataDesligamento: string;
  motivoDesligamento: string;
  avisoPrevio: string;
  fgtsDev: string;
  contribuicaoPrevidenciaria: string;
  // Etapa 4 — Contrato
  tipoInscricaoEstabelecimento: string;
  numeroInscricaoEstabelecimento: string;
  competenciaInicial: string;
  competenciaFinal: string;
  repercussaoProcesso: string;
  // Etapa 5 — Valores por competência
  competenciaValores: Record<string, CompetenciaValor>;
  // Etapa 6 — Tributos
  existeIrrf: string;
  existeContribSegurado: string;
  existeContribPatronal: string;
  existeSatGilrat: string;
  existeTerceiros: string;
  // Etapa 7 — Sucessão
  existeSucessao: string;
  existeGrupoEconomico: string;
  existeResponsabilidadeSolidaria: string;
  // Etapa 8 — Múltiplos
  multiplosTrabalhadores: string;
  multiplosPeriodos: string;
  multiplasCompetencias: string;
  // Etapa 9 — Finalização
  eventoSeraEnviado: string;
  tipoEvento: string;
  numeroReciboAnterior: string;
  // CCP/NINTER — campos para quando origemProcesso=2
  dataConciliacao: string;      // data da celebração CCP/NINTER (dtCCP)
  ambitoConciliacao: string;    // tipo CCP: "Empresa"|"Sindicato"|"NINTER" (tpCCP)
  // Categoria e campos legados
  categoriaEvento: string;
  baseDecimoTerceiro: string;
  vrDecimoTerceiro: string;
  irTipo: string;
  irBase: string;
  irImpDevido: string;
};

const empty: FormData = {
  cliente: "", escritorioInformante: "",
  origemProcesso: "", numeroProcesso: "", temObservacoes: "", observacoes: "",
  dataDecisao: "", transitoJulgado: "", responsabilidadeSubsidiaria: "",
  tipoInscricaoResponsavel: "", numeroInscricaoResponsavel: "", codMunicipio: "", uf: "", vara: "",
  cpfTrabalhador: "", nomeTrabalhador: "", dataNascimento: "",
  possuiNisPis: "", nisPis: "",
  reconhecimentoVinculo: "", matriculaExiste: "", matricula: "",
  categoriaEmpregado: "", tipoContrato: "", dataAdmissao: "",
  dataDesligamento: "", motivoDesligamento: "", avisoPrevio: "",
  fgtsDev: "", contribuicaoPrevidenciaria: "",
  tipoInscricaoEstabelecimento: "", numeroInscricaoEstabelecimento: "",
  competenciaInicial: "", competenciaFinal: "", repercussaoProcesso: "",
  competenciaValores: {},
  existeIrrf: "", existeContribSegurado: "", existeContribPatronal: "",
  existeSatGilrat: "", existeTerceiros: "",
  existeSucessao: "", existeGrupoEconomico: "", existeResponsabilidadeSolidaria: "",
  multiplosTrabalhadores: "", multiplosPeriodos: "", multiplasCompetencias: "",
  eventoSeraEnviado: "", tipoEvento: "", numeroReciboAnterior: "",
  dataConciliacao: "", ambitoConciliacao: "",
  categoriaEvento: "", baseDecimoTerceiro: "", vrDecimoTerceiro: "",
  irTipo: "", irBase: "", irImpDevido: "",
};

function Field({ label, hint, num, children }: { label: string; hint?: string; num?: number; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium">
        {num !== undefined && (
          <span className="inline-flex items-center justify-center h-5 w-5 rounded-full bg-primary/10 text-primary text-[10px] font-bold mr-1.5 shrink-0">{num}</span>
        )}
        {label}
      </Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function TextInput({ value, onChange, placeholder, type }: { value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return <Input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />;
}

function OutlinedInput({ label, value, onChange, required }: { label: string; value: string; onChange: (v: string) => void; required?: boolean }) {
  return (
    <div className="relative mt-1">
      <span className="absolute -top-[9px] left-2.5 bg-white px-1 text-[11px] leading-none text-[#777] z-10 max-w-[calc(100%-20px)] truncate">
        {label}{required ? " *" : ""}
      </span>
      <div className="border border-[#c8c8c8] rounded px-3 pt-3 pb-2 bg-white hover:border-[#999] transition-colors focus-within:border-primary">
        <input
          type="text"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0,00"
          className="w-full text-sm text-foreground outline-none bg-transparent placeholder:text-[#aaa]"
        />
      </div>
    </div>
  );
}

function YesNo({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Select value={value || "__none__"} onValueChange={(v) => onChange(v === "__none__" ? "" : v)}>
      <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
      <SelectContent>
        <SelectItem value="__none__">Selecione...</SelectItem>
        <SelectItem value="Sim">Sim</SelectItem>
        <SelectItem value="Não">Não</SelectItem>
      </SelectContent>
    </Select>
  );
}

function Sel({ value, onChange, options, placeholder }: { value: string; onChange: (v: string) => void; options: string[]; placeholder?: string }) {
  return (
    <Select value={value || "__none__"} onValueChange={(v) => onChange(v === "__none__" ? "" : v)}>
      <SelectTrigger><SelectValue placeholder={placeholder ?? "Selecione..."} /></SelectTrigger>
      <SelectContent>
        <SelectItem value="__none__">{placeholder ?? "Selecione..."}</SelectItem>
        {options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function StepIndicator({ steps, current }: { steps: string[]; current: number }) {
  return (
    <div className="flex items-start gap-0 mb-8 overflow-x-auto pb-2">
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <div key={i} className="flex items-center flex-1 last:flex-none min-w-0">
            <div className="flex flex-col items-center shrink-0">
              <div className={cn(
                "h-7 w-7 rounded-full flex items-center justify-center text-xs font-semibold border-2 transition-colors",
                done ? "bg-primary border-primary text-primary-foreground" :
                active ? "bg-primary/10 border-primary text-primary" :
                "bg-muted border-border text-muted-foreground",
              )}>
                {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </div>
              <span className={cn("text-[10px] mt-1 text-center leading-tight max-w-[60px]",
                active ? "text-primary font-medium" : "text-muted-foreground")}>
                {label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className={cn("flex-1 h-0.5 mx-1 mt-[-14px]", done ? "bg-primary" : "bg-border")} />
            )}
          </div>
        );
      })}
    </div>
  );
}

function parseCompetencia(s: string): { month: number; year: number } | null {
  const parts = s.trim().split("/");
  if (parts.length !== 2) return null;
  const month = parseInt(parts[0], 10);
  const year = parseInt(parts[1], 10);
  if (isNaN(month) || isNaN(year) || month < 1 || month > 12) return null;
  return { month, year };
}

function getCompetenciasNoIntervalo(inicial: string, final: string): string[] {
  const start = parseCompetencia(inicial);
  const end = parseCompetencia(final);
  if (!start || !end) return [];
  const result: string[] = [];
  let y = start.year;
  let m = start.month;
  const maxIterations = 200;
  let i = 0;
  while ((y < end.year || (y === end.year && m <= end.month)) && i < maxIterations) {
    result.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) { m = 1; y++; }
    i++;
  }
  return result;
}

function ValoresStep({
  competenciaInicial,
  competenciaFinal,
  valores,
  onChange,
  onBulkImport,
}: {
  competenciaInicial: string;
  competenciaFinal: string;
  valores: Record<string, CompetenciaValor>;
  onChange: (key: string, field: keyof CompetenciaValor, val: string | boolean) => void;
  onBulkImport: (imported: Record<string, CompetenciaValor>) => void;
}) {
  const competencias = getCompetenciasNoIntervalo(competenciaInicial, competenciaFinal);
  const years = Array.from(new Set(competencias.map((c) => c.split("-")[0]))).sort();
  const [activeYear, setActiveYear] = useState<string>(years[0] ?? "");
  const [activeMonth, setActiveMonth] = useState<string>("");
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const monthsForYear = competencias.filter((c) => c.startsWith(activeYear + "-")).map((c) => c.split("-")[1]);

  useEffect(() => {
    if (years.length > 0 && !activeYear) setActiveYear(years[0]);
  }, [years]);

  useEffect(() => {
    if (monthsForYear.length > 0) setActiveMonth(monthsForYear[0]);
  }, [activeYear]);

  function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (result) => {
        const imported: Record<string, CompetenciaValor> = {};
        let count = 0;
        for (const row of result.data) {
          // Aceita "MM/AAAA" ou "AAAA-MM"
          let compKey = "";
          const rawComp = (row["competencia"] ?? row["competência"] ?? "").trim();
          if (/^\d{4}-\d{2}$/.test(rawComp)) {
            compKey = rawComp;
          } else if (/^\d{2}\/\d{4}$/.test(rawComp)) {
            const [mm, aaaa] = rawComp.split("/");
            compKey = `${aaaa}-${mm}`;
          }
          if (!compKey) continue;
          const prev = valores[compKey] ?? emptyCV();
          const parseFgts = (v: string) => v?.toLowerCase() === "sim" || v === "1" || v?.toLowerCase() === "true";
          imported[compKey] = {
            baseCP: row["base_cp_remuneracao"] ?? row["base_cp"] ?? prev.baseCP,
            baseCPDecimoTerceiro: row["base_cp_decimo_terceiro"] ?? prev.baseCPDecimoTerceiro,
            preencherFGTS: parseFgts(row["preencher_fgts"] ?? "") || prev.preencherFGTS,
            baseFGTS: row["base_fgts"] ?? prev.baseFGTS,
            baseFGTSSefip: row["base_fgts_sefip"] ?? prev.baseFGTSSefip,
            baseFGTSAnterior: row["base_fgts_anterior"] ?? prev.baseFGTSAnterior,
            preencherFGTSDec: parseFgts(row["preencher_fgts_dec"] ?? "") || prev.preencherFGTSDec,
            baseFGTSDec: row["base_fgts_dec"] ?? prev.baseFGTSDec,
            baseFGTSDecSefip: row["base_fgts_dec_sefip"] ?? prev.baseFGTSDecSefip,
            baseFGTSDecAnterior: row["base_fgts_dec_anterior"] ?? prev.baseFGTSDecAnterior,
          };
          count++;
        }
        if (count === 0) {
          toast({ title: "Nenhuma competência reconhecida na planilha", variant: "destructive" });
        } else {
          onBulkImport(imported);
          toast({ title: `${count} competência(s) importada(s) com sucesso!` });
        }
      },
      error: () => toast({ title: "Erro ao ler a planilha", variant: "destructive" }),
    });
  }

  if (competencias.length === 0) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-center">
        <p className="text-sm text-amber-700 font-medium">Defina a competência inicial e final no passo anterior para lançar os valores.</p>
      </div>
    );
  }

  const key = `${activeYear}-${activeMonth}`;
  const val = valores[key] ?? emptyCV();

  return (
    <div className="space-y-0">
      {/* Import bar */}
      <div className="flex items-center justify-between pb-4 mb-1 border-b border-border">
        <p className="text-xs text-muted-foreground">
          Preencha os valores por competência ou importe uma planilha com todas as seções (4.4, 4.5 e 4.6) de uma vez.
        </p>
        <input ref={fileRef} type="file" accept=".csv,.txt" className="hidden" onChange={handleImport} />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => fileRef.current?.click()}
          className="shrink-0 ml-4 gap-2"
        >
          <FileSpreadsheet className="h-4 w-4" />
          Importar Planilha
        </Button>
      </div>

      {/* Year tabs */}
      <div className="border-b border-border">
        <div className="flex gap-0">
          {years.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => setActiveYear(y)}
              className={cn(
                "px-5 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors",
                activeYear === y
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {y}
            </button>
          ))}
        </div>
      </div>

      {/* Month tabs */}
      <div className="border-b border-border bg-muted/30">
        <div className="flex gap-0">
          {monthsForYear.map((mm) => {
            const monthIdx = parseInt(mm, 10) - 1;
            return (
              <button
                key={mm}
                type="button"
                onClick={() => setActiveMonth(mm)}
                className={cn(
                  "px-4 py-2 text-xs font-semibold border-b-2 -mb-px transition-colors",
                  activeMonth === mm
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                {MESES_ABREV[monthIdx]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Fields for selected competência */}
      <div className="pt-8 space-y-8 bg-white">

        {/* 4.4 — Contribuição Previdenciária */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-7">
          <OutlinedInput
            label="Valor da base de cálculo da contribuição previdenciária sobre a remuneração"
            required
            value={val.baseCP}
            onChange={(v) => onChange(key, "baseCP", v)}
          />
          <OutlinedInput
            label="Valor da base de cálculo da contribuição previdenciária sobre o 13º salário"
            value={val.baseCPDecimoTerceiro}
            onChange={(v) => onChange(key, "baseCPDecimoTerceiro", v)}
          />
        </div>

        {/* Separator */}
        <div className="border-t border-dashed border-[#d5d5d5]" />

        {/* 4.5 — FGTS */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <button type="button" className="text-sm text-primary font-medium hover:underline text-left">
              Informações referentes a bases de cálculo de FGTS para geração de guia
            </button>
            <HelpCircle className="h-4 w-4 text-muted-foreground shrink-0" />
          </div>

          <div className="flex items-center gap-2.5">
            <Checkbox
              id={`fgts-${key}`}
              checked={val.preencherFGTS}
              onCheckedChange={(checked) => onChange(key, "preencherFGTS", !!checked)}
            />
            <label htmlFor={`fgts-${key}`} className="text-sm font-medium cursor-pointer select-none">
              Preencher informações?
            </label>
          </div>

          {val.preencherFGTS && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-7 pt-1">
              <OutlinedInput
                label="Valor da base de cálculo de FGTS"
                required
                value={val.baseFGTS}
                onChange={(v) => onChange(key, "baseFGTS", v)}
              />
              <OutlinedInput
                label="Valor da base de cálculo de FGTS declarada apenas em SEFIP"
                value={val.baseFGTSSefip}
                onChange={(v) => onChange(key, "baseFGTSSefip", v)}
              />
              <div className="sm:col-span-2">
                <OutlinedInput
                  label="Valor da base de cálculo de FGTS declarada anteriormente no eSocial e ainda não recolhida"
                  value={val.baseFGTSAnterior}
                  onChange={(v) => onChange(key, "baseFGTSAnterior", v)}
                />
              </div>
            </div>
          )}
        </div>

        {/* Separator */}
        <div className="border-t border-dashed border-[#d5d5d5]" />

        {/* 4.6 — FGTS 13º Salário */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <button type="button" className="text-sm text-primary font-medium hover:underline text-left">
              Informações referentes a bases de cálculo de FGTS 13º salário para geração de guia
            </button>
            <HelpCircle className="h-4 w-4 text-muted-foreground shrink-0" />
          </div>

          <div className="flex items-center gap-2.5">
            <Checkbox
              id={`fgts-dec-${key}`}
              checked={val.preencherFGTSDec}
              onCheckedChange={(checked) => onChange(key, "preencherFGTSDec", !!checked)}
            />
            <label htmlFor={`fgts-dec-${key}`} className="text-sm font-medium cursor-pointer select-none">
              Preencher informações?
            </label>
          </div>

          {val.preencherFGTSDec && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-7 pt-1">
              <OutlinedInput
                label="Valor da base de cálculo de FGTS 13º salário"
                required
                value={val.baseFGTSDec}
                onChange={(v) => onChange(key, "baseFGTSDec", v)}
              />
              <OutlinedInput
                label="Valor da base de cálculo de FGTS 13º declarada apenas em SEFIP"
                value={val.baseFGTSDecSefip}
                onChange={(v) => onChange(key, "baseFGTSDecSefip", v)}
              />
              <div className="sm:col-span-2">
                <OutlinedInput
                  label="Valor da base de cálculo de FGTS 13º declarada anteriormente no eSocial e ainda não recolhida"
                  value={val.baseFGTSDecAnterior}
                  onChange={(v) => onChange(key, "baseFGTSDecAnterior", v)}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Formulario({ lockedCliente, onBack }: { lockedCliente?: string; onBack?: () => void } = {}) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormData>({ ...empty, cliente: lockedCliente ?? "" });
  const [clientes, setClientes] = useState<ClienteAdmin[]>([]);
  const [escritorios, setEscritorios] = useState<Escritorio[]>([]);

  // IBGE — estados e municípios para a vara judicial
  const { estados } = useIbgeEstados();
  const { municipios, loading: municipiosLoading } = useIbgeMunicipios(form.uf);

  useEffect(() => {
    apiFetch("/api/admin/clientes").then((data) => setClientes(data as ClienteAdmin[]));
  }, []);

  useEffect(() => {
    if (!form.cliente) { setEscritorios([]); return; }
    const cliente = clientes.find((c) => c.nome === form.cliente);
    if (!cliente) { setEscritorios([]); return; }
    apiFetch(`/api/admin/escritorios?clienteId=${cliente.id}`).then((data) => {
      setEscritorios(data as Escritorio[]);
      if (!lockedCliente) setForm((f) => ({ ...f, escritorioInformante: "" }));
    });
  }, [form.cliente, clientes]);

  const set = (key: keyof FormData) => (val: string) => setForm((f) => ({ ...f, [key]: val }));

  function setValorCompetencia(key: string, field: keyof CompetenciaValor, val: string | boolean) {
    setForm((f) => {
      const prev = f.competenciaValores[key] ?? emptyCV();
      return {
        ...f,
        competenciaValores: { ...f.competenciaValores, [key]: { ...prev, [field]: val } },
      };
    });
  }

  function bulkImportValores(imported: Record<string, CompetenciaValor>) {
    setForm((f) => ({
      ...f,
      competenciaValores: { ...f.competenciaValores, ...imported },
    }));
  }

  const createForm = useCreateProcessForm({
    mutation: {
      onSuccess: (data) => {
        qc.invalidateQueries({ queryKey: getListProcessFormsQueryKey() });
        toast({ title: "Formulário enviado com sucesso!" });
        if (onBack) { onBack(); } else { setLocation(`/formularios/${data.id}`); }
      },
      onError: () => toast({ title: "Erro ao enviar formulário", variant: "destructive" }),
    },
  });

  function next() {
    if (step === 0 && !form.cliente) {
      toast({ title: "Selecione o cliente vinculado", variant: "destructive" }); return;
    }
    if (step === 2 && (!form.nomeTrabalhador || !form.cpfTrabalhador)) {
      toast({ title: "Nome e CPF do trabalhador são obrigatórios", variant: "destructive" }); return;
    }
    setStep((s) => Math.min(s + 1, STEP_LABELS.length - 1));
  }
  function prev() { setStep((s) => Math.max(s - 1, 0)); }

  function submit() {
    if (!form.nomeTrabalhador || !form.cpfTrabalhador) {
      toast({ title: "Nome e CPF do trabalhador são obrigatórios", variant: "destructive" }); return;
    }
    const payload = {
      ...form,
      nomeReclamante: form.nomeTrabalhador,
      cpfReclamante: form.cpfTrabalhador,
      categoriaEvento: form.categoriaEvento || null,
      baseDecimoTerceiro: form.baseDecimoTerceiro || null,
      vrDecimoTerceiro: form.vrDecimoTerceiro || null,
      irTipo: form.irTipo || null,
      irBase: form.irBase || null,
      irImpDevido: form.irImpDevido || null,
      repercussaoProcesso: form.repercussaoProcesso || null,
      tipoInscricaoEstabelecimento: form.tipoInscricaoEstabelecimento || null,
      numeroInscricaoEstabelecimento: form.numeroInscricaoEstabelecimento || null,
      competenciaValores: Object.keys(form.competenciaValores).length > 0
        ? JSON.stringify(form.competenciaValores)
        : null,
    };
    createForm.mutate({ data: payload as Parameters<typeof createForm.mutate>[0]["data"] });
  }

  const backAction = onBack ? (
    <Button variant="ghost" size="sm" onClick={onBack}>
      <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />Formulários
    </Button>
  ) : (
    <Button variant="ghost" size="sm" asChild>
      <Link href="/formularios"><ArrowLeft className="h-3.5 w-3.5 mr-1.5" />Formulários</Link>
    </Button>
  );

  const formContent = (
    <div className="max-w-3xl">
      <StepIndicator steps={STEP_LABELS} current={step} />

      {/* ─── Step 0: Escritório & Cliente ─────────────────────────────────── */}
      {step === 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Escritório & Cliente Responsável</CardTitle>
            <p className="text-xs text-muted-foreground mt-1">Identifique o escritório informante e o cliente vinculado a este processo.</p>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-3">
            <Field label="Tipo de evento eSocial" hint="Define o evento que será gerado para este processo">
              <Sel value={form.categoriaEvento} onChange={set("categoriaEvento")}
                options={["S-2500", "S-2501"]} placeholder="Selecione o tipo" />
            </Field>
            <Field label="Cliente vinculado *" hint={!lockedCliente ? "Selecione o cliente primeiro para carregar os escritórios" : undefined}>
              {lockedCliente ? (
                <div className="flex h-9 w-full items-center rounded-md border border-input bg-muted/40 px-3 py-2 text-sm text-muted-foreground cursor-not-allowed select-none">
                  {lockedCliente}
                </div>
              ) : (
                <Sel value={form.cliente} onChange={set("cliente")} options={clientes.map((c) => c.nome)} placeholder="Selecione o cliente" />
              )}
            </Field>
            <Field label="Escritório informante" hint={!form.cliente ? "Selecione o cliente primeiro" : escritorios.length === 0 ? "Nenhum escritório cadastrado para este cliente" : undefined}>
              <Select
                value={form.escritorioInformante || "__none__"}
                onValueChange={(v) => set("escritorioInformante")(v === "__none__" ? "" : v)}
                disabled={!form.cliente || escritorios.length === 0}
              >
                <SelectTrigger>
                  <SelectValue placeholder={!form.cliente ? "Selecione o cliente primeiro" : "Selecione o escritório"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Selecione o escritório</SelectItem>
                  {escritorios.map((e) => (
                    <SelectItem key={e.id} value={e.nome}>{e.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </CardContent>
        </Card>
      )}

      {/* ─── Step 1: Etapa 1 — Identificação do Processo ─────────────────── */}
      {step === 1 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Etapa 1 — Identificação do Processo</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-3">
            <Field label="Origem do processo" num={1}>
              <Sel value={form.origemProcesso} onChange={set("origemProcesso")}
                options={[
                  "1 — Processo judicial trabalhista",
                  "2 — Demanda submetida à CCP ou ao NINTER",
                  "3 — Processo da Justiça Comum",
                ]} />
            </Field>
            <Field label="Número do processo trabalhista" num={2}>
              <TextInput value={form.numeroProcesso} onChange={set("numeroProcesso")} placeholder="0000000-00.0000.0.00.0000" />
            </Field>
            <Field label="Há observações do processo?" num={3}>
              <YesNo value={form.temObservacoes} onChange={set("temObservacoes")} />
            </Field>
            {form.temObservacoes === "Sim" && (
              <div className="sm:col-span-2">
                <Field label="Texto das observações">
                  <Textarea value={form.observacoes} onChange={(e) => set("observacoes")(e.target.value)}
                    placeholder="Descreva as observações relevantes do processo..." rows={3} />
                </Field>
              </div>
            )}
            <Field label="Data da decisão/acordo" num={4} hint="Formato eSocial: AAAA-MM-DD">
              <TextInput type="date" value={form.dataDecisao} onChange={set("dataDecisao")} />
            </Field>
            <Field label="O trânsito em julgado ocorreu?" num={5}>
              <YesNo value={form.transitoJulgado} onChange={set("transitoJulgado")} />
            </Field>
            {/* CCP/NINTER — campos obrigatórios quando origem=2 */}
            {(form.origemProcesso === "2 — Demanda submetida à CCP ou ao NINTER" || form.origemProcesso === "2") && (
              <>
                <Field label="Data da celebração do acordo (CCP/NINTER)" hint="Formato eSocial: AAAA-MM-DD">
                  <TextInput type="date" value={form.dataConciliacao} onChange={set("dataConciliacao")} />
                </Field>
                <Field label="Tipo de CCP / NINTER">
                  <Sel value={form.ambitoConciliacao} onChange={set("ambitoConciliacao")}
                    options={[
                      "Empresa",
                      "Sindicato",
                      "NINTER",
                    ]} />
                </Field>
              </>
            )}
            {/* Dados da Vara — campos obrigatórios quando origem=1 ou origem=3 */}
            {(form.origemProcesso === "1 — Processo judicial trabalhista" || form.origemProcesso === "3 — Processo da Justiça Comum" || form.origemProcesso === "1" || form.origemProcesso === "3" || form.origemProcesso === "Processo Judicial Trabalhista") && (
              <>
                <Field label="UF da vara" hint="Estado onde tramita o processo">
                  <Select
                    value={form.uf || "__none__"}
                    onValueChange={(v) => {
                      const sigla = v === "__none__" ? "" : v;
                      set("uf")(sigla);
                      set("codMunicipio")(""); // reset município ao trocar UF
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o estado..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Selecione o estado...</SelectItem>
                      {estados.map((e) => (
                        <SelectItem key={e.sigla} value={e.sigla}>
                          {e.nome} ({e.sigla})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>

                <Field label="Município da vara" hint={form.codMunicipio ? `Código IBGE: ${form.codMunicipio}` : "Selecione o estado primeiro"}>
                  <Select
                    value={form.codMunicipio || "__none__"}
                    onValueChange={(v) => set("codMunicipio")(v === "__none__" ? "" : v)}
                    disabled={!form.uf || municipiosLoading}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={!form.uf ? "Selecione o estado primeiro" : municipiosLoading ? "Carregando municípios..." : "Selecione o município..."} />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      <SelectItem value="__none__">Selecione o município...</SelectItem>
                      {municipios.map((m) => (
                        <SelectItem key={m.id} value={String(m.id)}>
                          {m.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>

                <Field label="Identificação da vara" hint="Número ou nome da vara trabalhista">
                  <TextInput value={form.vara} onChange={set("vara")} placeholder="Ex: 1ª Vara do Trabalho" />
                </Field>
              </>
            )}
            <Field label="Existe responsabilidade indireta/subsidiária?" num={6}>
              <YesNo value={form.responsabilidadeSubsidiaria} onChange={set("responsabilidadeSubsidiaria")} />
            </Field>
            {form.responsabilidadeSubsidiaria === "Sim" && (
              <>
                <Field label="6.1 — Tipo de inscrição do responsável">
                  <Sel value={form.tipoInscricaoResponsavel} onChange={set("tipoInscricaoResponsavel")} options={["CNPJ", "CPF"]} />
                </Field>
                <Field label="6.2 — Número da inscrição do responsável">
                  <TextInput value={form.numeroInscricaoResponsavel} onChange={set("numeroInscricaoResponsavel")} placeholder="Número de inscrição" />
                </Field>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* ─── Step 2: Etapa 2 — Identificação do Trabalhador ──────────────── */}
      {step === 2 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Etapa 2 — Identificação do Trabalhador</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-3">
            <Field label="CPF do trabalhador *" num={7}>
              <TextInput value={form.cpfTrabalhador} onChange={set("cpfTrabalhador")} placeholder="000.000.000-00" />
            </Field>
            <Field label="Nome do trabalhador *" num={8}>
              <TextInput value={form.nomeTrabalhador} onChange={set("nomeTrabalhador")} placeholder="Nome completo" />
            </Field>
            <Field label="Data de nascimento" num={9} hint="Formato eSocial: AAAA-MM-DD">
              <TextInput type="date" value={form.dataNascimento} onChange={set("dataNascimento")} />
            </Field>
            <Field label="Trabalhador possui NIS/PIS?" num={10}>
              <YesNo value={form.possuiNisPis} onChange={set("possuiNisPis")} />
            </Field>
            {form.possuiNisPis === "Sim" && (
              <Field label="Número do NIS/PIS">
                <TextInput value={form.nisPis} onChange={set("nisPis")} placeholder="000.00000.00-0" />
              </Field>
            )}
          </CardContent>
        </Card>
      )}

      {/* ─── Step 3: Etapa 3 — Reconhecimento do Vínculo ─────────────────── */}
      {step === 3 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Etapa 3 — Reconhecimento do Vínculo</CardTitle>
            <p className="text-xs text-muted-foreground mt-1">Esta é uma das perguntas mais importantes do S-2500.</p>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-3">
            <div className="sm:col-span-2">
              <Field label="Houve reconhecimento de vínculo?" num={11}>
                <div className="max-w-xs">
                  <YesNo value={form.reconhecimentoVinculo} onChange={set("reconhecimentoVinculo")} />
                </div>
              </Field>
            </div>

            {form.reconhecimentoVinculo === "Sim" && (
              <>
                <Field label="Existe matrícula no eSocial?" num={12}>
                  <YesNo value={form.matriculaExiste} onChange={set("matriculaExiste")} />
                </Field>
                {form.matriculaExiste === "Sim" && (
                  <Field label="Informar matrícula">
                    <TextInput value={form.matricula} onChange={set("matricula")} placeholder="Número da matrícula" />
                  </Field>
                )}
                {form.matriculaExiste === "Não" && (
                  <Field label="Categoria do trabalhador" num={13}>
                    <Sel value={form.categoriaEmpregado} onChange={set("categoriaEmpregado")}
                      options={[
                        "101 — Empregado CLT",
                        "102 — Empregado doméstico",
                        "103 — Aprendiz",
                        "111 — Empregado contrato temporário",
                        "721 — Diretor não empregado",
                      ]} />
                  </Field>
                )}
              </>
            )}

            <Field label="Situação do contrato no eSocial (tpContr)" num={14}
              hint="Informe como o vínculo está ou será tratado no S-2500">
              <Sel value={form.tipoContrato} onChange={set("tipoContrato")}
                options={[
                  "1 — Vínculo registrado no eSocial (sem alteração de datas)",
                  "2 — Vínculo registrado no eSocial (com alteração de data de admissão)",
                  "3 — Vínculo registrado no eSocial (com inclusão/alteração de data de desligamento)",
                  "4 — Vínculo registrado no eSocial (com alteração de admissão e desligamento)",
                  "5 — Reconhecimento de vínculo empregatício (não registrado no eSocial)",
                  "6 — Sem vínculo empregatício — TSVE (contribuinte individual, diretor, etc.)",
                  "7 — Vínculo formalizado em período anterior ao eSocial",
                  "8 — Responsabilidade indireta",
                  "9 — Unicidade contratual",
                ]} />
            </Field>
            <Field label="Data de admissão reconhecida" num={15} hint="Formato eSocial: AAAA-MM-DD">
              <TextInput type="date" value={form.dataAdmissao} onChange={set("dataAdmissao")} />
            </Field>
            <Field label="Data de desligamento" num={16} hint="Formato eSocial: AAAA-MM-DD (deixe em branco se não houver desligamento)">
              <TextInput type="date" value={form.dataDesligamento} onChange={set("dataDesligamento")} />
            </Field>
            <Field label="Motivo do desligamento" num={17}>
              <Sel value={form.motivoDesligamento} onChange={set("motivoDesligamento")}
                options={[
                  "01 — Rescisão c/ justa causa — iniciativa do empregado (art. 482)",
                  "02 — Rescisão s/ justa causa — iniciativa do empregador",
                  "03 — Rescisão antecipada a termo — empregador",
                  "04 — Rescisão antecipada a termo — empregado",
                  "05 — Término contrato a prazo c/ aviso",
                  "06 — Término contrato a prazo s/ aviso",
                  "07 — Rescisão por justa causa — empregador",
                  "08 — Rescisão indireta (art. 483 CLT)",
                  "09 — Rescisão por culpa recíproca",
                  "10 — Falecimento do empregado",
                  "11 — Pedido de demissão s/ justa causa",
                  "12 — Término de contrato de aprendiz",
                  "34 — Acordo empregado/empregador (art. 484-A CLT)",
                  "99 — Outros",
                ]} />
            </Field>
            <Field label="Indicativo de aviso prévio" num={18}>
              <Sel value={form.avisoPrevio} onChange={set("avisoPrevio")}
                options={[
                  "1 — Trabalhado",
                  "2 — Indenizado pelo empregador",
                  "3 — Dispensado do cumprimento",
                ]} />
            </Field>
            <Field label="Houve FGTS devido?" num={19}>
              <YesNo value={form.fgtsDev} onChange={set("fgtsDev")} />
            </Field>
            <Field label="Houve contribuição previdenciária?" num={20}>
              <YesNo value={form.contribuicaoPrevidenciaria} onChange={set("contribuicaoPrevidenciaria")} />
            </Field>
          </CardContent>
        </Card>
      )}

      {/* ─── Step 4: Informações do Contrato ──────────────────────────────── */}
      {step === 4 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Etapa 4 — Informações do Contrato</CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Identificação do estabelecimento responsável pelo pagamento ao trabalhador dos valores informados.
            </p>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-3">
            <Field label="Tipo de Inscrição *" num={21}>
              <Sel value={form.tipoInscricaoEstabelecimento} onChange={set("tipoInscricaoEstabelecimento")}
                options={["CNPJ", "CPF", "CAEPF", "CNO"]} />
            </Field>
            <Field label="Número de Inscrição *" num={22}>
              <TextInput value={form.numeroInscricaoEstabelecimento} onChange={set("numeroInscricaoEstabelecimento")} placeholder="00.000.000/0000-00" />
            </Field>

            <div className="sm:col-span-2 border-t border-border pt-4 mt-1" />

            <Field label="Início do Processo *" num={23} hint="Formato MM/AAAA">
              <TextInput value={form.competenciaInicial} onChange={set("competenciaInicial")} placeholder="MM/AAAA" />
            </Field>
            <Field label="Fim do Processo *" num={24} hint="Formato MM/AAAA">
              <TextInput value={form.competenciaFinal} onChange={set("competenciaFinal")} placeholder="MM/AAAA" />
            </Field>

          </CardContent>
        </Card>
      )}

      {/* ─── Step 5: Sucessão / Responsabilidade ────────────────────────── */}
      {step === 5 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Etapa 5 — Sucessão / Responsabilidade</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-3">
            <Field label="Existe sucessão trabalhista?" num={31}>
              <YesNo value={form.existeSucessao} onChange={set("existeSucessao")} />
            </Field>
            <Field label="Existe grupo econômico?" num={32}>
              <YesNo value={form.existeGrupoEconomico} onChange={set("existeGrupoEconomico")} />
            </Field>
            <Field label="Houve responsabilidade solidária?" num={33}>
              <YesNo value={form.existeResponsabilidadeSolidaria} onChange={set("existeResponsabilidadeSolidaria")} />
            </Field>
          </CardContent>
        </Card>
      )}

      {/* ─── Step 6: Processos Múltiplos ────────────────────────────────── */}
      {step === 6 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Etapa 6 — Processos Múltiplos</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-3">
            <Field label="O processo possui múltiplos trabalhadores?" num={34}>
              <YesNo value={form.multiplosTrabalhadores} onChange={set("multiplosTrabalhadores")} />
            </Field>
            <Field label="O trabalhador possui múltiplos períodos?" num={35}>
              <YesNo value={form.multiplosPeriodos} onChange={set("multiplosPeriodos")} />
            </Field>
            <Field label="Existem múltiplas competências?" num={36}>
              <YesNo value={form.multiplasCompetencias} onChange={set("multiplasCompetencias")} />
            </Field>
          </CardContent>
        </Card>
      )}

      {/* ─── Step 7: Finalização ─────────────────────────────────────────── */}
      {step === 7 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Etapa 7 — Finalização</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-3">
            <Field label="O evento será enviado?" num={37}>
              <YesNo value={form.eventoSeraEnviado} onChange={set("eventoSeraEnviado")} />
            </Field>
            <Field label="Evento será:" num={38}>
              <Sel value={form.tipoEvento} onChange={set("tipoEvento")} options={["Original", "Retificação"]} />
            </Field>
            <Field label="Número do recibo anterior" num={39}>
              <Sel value={form.numeroReciboAnterior} onChange={set("numeroReciboAnterior")}
                options={["Informado", "Não se aplica"]} />
            </Field>
            {form.numeroReciboAnterior === "Informado" && (
              <Field label="Informe o número do recibo anterior">
                <TextInput value={form.numeroInscricaoResponsavel} onChange={set("numeroInscricaoResponsavel")} placeholder="Número do recibo" />
              </Field>
            )}

            <div className="sm:col-span-2 rounded-lg bg-muted/30 border border-border p-4 space-y-1.5 text-sm mt-2">
              <p className="font-semibold mb-2">Resumo do Formulário</p>
              <div className="flex justify-between"><span className="text-muted-foreground">Evento eSocial</span><span className="font-semibold text-primary">{form.categoriaEvento || "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Trabalhador</span><span className="font-medium">{form.nomeTrabalhador || "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">CPF</span><span>{form.cpfTrabalhador || "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Nº Processo</span><span>{form.numeroProcesso || "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Cliente</span><span>{form.cliente || "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Escritório</span><span>{form.escritorioInformante || "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Origem</span><span>{form.origemProcesso || "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Reconhec. vínculo</span><span>{form.reconhecimentoVinculo || "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Período</span><span>{form.competenciaInicial && form.competenciaFinal ? `${form.competenciaInicial} a ${form.competenciaFinal}` : "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Tipo evento</span><span>{form.tipoEvento || "—"}</span></div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Navigation */}
      <div className="flex justify-between mt-6">
        <Button variant="outline" onClick={prev} disabled={step === 0}>
          <ArrowLeft className="h-4 w-4 mr-2" />Anterior
        </Button>
        {step < STEP_LABELS.length - 1 ? (
          <Button onClick={next}>
            Próximo<ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        ) : (
          <Button onClick={submit} disabled={createForm.isPending}>
            <Send className="h-4 w-4 mr-2" />
            {createForm.isPending ? "Enviando..." : "Enviar Formulário"}
          </Button>
        )}
      </div>
    </div>
  );

  if (lockedCliente) {
    return <>{formContent}</>;
  }

  return (
    <AppLayout title="Formulário S-2500" actions={backAction}>
      {formContent}
    </AppLayout>
  );
}
