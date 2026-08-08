import fs from "node:fs";
import type { processFormsTable } from "@workspace/db";
import type { S2500Data, S2501Data, S2501TribRow } from "./esocial-xml.js";

export interface ValidationError {
  campo: string;
  mensagem: string;
  comoCorrigir: string;
}

export interface EmployeeValidationRecord {
  cpf: string;
  nome: string;
  matricula: string;
  dataAdmissao: string;
  dataDesligamento: string;
}

type ProcessForm = typeof processFormsTable.$inferSelect;

const UFS = new Set([
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
  "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
  "RS", "RO", "RR", "SC", "SP", "SE", "TO",
]);

// These domains are taken from the eSocial v_S_01_03_00 XSD supplied with
// the project. Values are validated after legacy labels have been resolved.
const DOMAINS = {
  tpInsc: new Set(["1", "2"]),
  tpAmb: new Set(["1", "2", "7", "8", "9"]),
  indRetif: new Set(["1", "2"]),
  procEmi: new Set(["1", "2", "3", "4", "22"]),
  origem: new Set(["1", "2", "3"]),
  tpContr: new Set(["1", "2", "3", "4", "5", "6", "7", "8", "9"]),
  simNao: new Set(["S", "N"]),
  tpCCP: new Set(["1", "2", "3"]),
  tpRegTrab: new Set(["1", "2"]),
  tpRegPrev: new Set(["1", "2", "3"]),
  undSalFixo: new Set(["1", "2", "3", "4", "5", "6", "7"]),
  indReperc: new Set(["1", "2", "3", "4", "5"]),
};

interface IbgeMunicipio {
  id: number;
  microrregiao?: { mesorregiao?: { UF?: { sigla?: string } } };
}

const IBGE_CACHE_PATH = "/tmp/ibge-municipios-cache.json";
const IBGE_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 h

let ibgeMunicipiosPromise: Promise<Map<string, string>> | undefined;

/** Load the municipality map from the disk cache, if present and fresh enough. */
function loadDiskCache(): Map<string, string> | null {
  try {
    const stat = fs.statSync(IBGE_CACHE_PATH);
    if (Date.now() - stat.mtimeMs > IBGE_CACHE_MAX_AGE_MS) return null;
    const raw = JSON.parse(fs.readFileSync(IBGE_CACHE_PATH, "utf8")) as Record<string, string>;
    const m = new Map(Object.entries(raw));
    if (m.size >= 5_000) return m;
  } catch {
    /* no cache or corrupt — ignore */
  }
  return null;
}

/** Persist the municipality map to disk so it survives server restarts. */
function saveDiskCache(m: Map<string, string>): void {
  try {
    fs.writeFileSync(IBGE_CACHE_PATH, JSON.stringify(Object.fromEntries(m)), "utf8");
  } catch {
    /* non-fatal — disk write failure must not break validation */
  }
}

/**
 * The official IBGE municipality list is fetched once, kept in memory, and
 * persisted to /tmp so it survives server restarts.  We fail closed if the
 * authoritative table cannot be consulted and no disk cache is available:
 * accepting an arbitrary seven-digit number would be worse than asking the
 * user to retry.
 */
function getIbgeMunicipios(): Promise<Map<string, string>> {
  if (!ibgeMunicipiosPromise) {
    // Serve from disk cache immediately if available and fresh
    const cached = loadDiskCache();
    if (cached) {
      ibgeMunicipiosPromise = Promise.resolve(cached);
      // Refresh in background without blocking the current request
      refreshIbgeInBackground();
      return ibgeMunicipiosPromise;
    }

    ibgeMunicipiosPromise = fetchIbgeMunicipios().catch((error) => {
      // On network failure, try to serve a stale disk cache rather than
      // blocking all transmissions
      const stale = loadDiskCache();
      if (stale) {
        ibgeMunicipiosPromise = Promise.resolve(stale);
        return stale;
      }
      ibgeMunicipiosPromise = undefined;
      throw error;
    });
  }
  return ibgeMunicipiosPromise;
}

async function fetchIbgeMunicipios(): Promise<Map<string, string>> {
  const response = await fetch(
    "https://servicodados.ibge.gov.br/api/v1/localidades/municipios?orderBy=id",
    { signal: AbortSignal.timeout(15_000) },
  );
  if (!response.ok) {
    throw new Error(`IBGE respondeu HTTP ${response.status}`);
  }
  const rows = await response.json() as IbgeMunicipio[];
  const result = new Map<string, string>();
  for (const row of rows) {
    if (Number.isInteger(row.id) && row.microrregiao?.mesorregiao?.UF?.sigla) {
      result.set(String(row.id), row.microrregiao.mesorregiao.UF.sigla);
    }
  }
  if (result.size < 5_000) {
    throw new Error("a tabela do IBGE retornou quantidade insuficiente de municípios");
  }
  saveDiskCache(result);
  return result;
}

function refreshIbgeInBackground(): void {
  fetchIbgeMunicipios()
    .then((fresh) => { ibgeMunicipiosPromise = Promise.resolve(fresh); })
    .catch(() => { /* keep the cached version on error */ });
}

function valueOf(
  direct: unknown,
  fallback: unknown,
): string {
  if (direct !== undefined && direct !== null && String(direct).trim() !== "") {
    return String(direct);
  }
  return fallback === undefined || fallback === null ? "" : String(fallback);
}

function leadingCode(value: string): string {
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return trimmed;
  return trimmed.match(/^(\d+)\s*[-—:]/)?.[1] ?? trimmed;
}

function add(
  errors: ValidationError[],
  campo: string,
  mensagem: string,
  comoCorrigir: string,
): void {
  errors.push({ campo, mensagem, comoCorrigir });
}

function validateDomain(
  errors: ValidationError[],
  campo: string,
  value: string,
  accepted: Set<string>,
  example: string,
): void {
  if (!accepted.has(value)) {
    add(
      errors,
      campo,
      `Valor '${value || "(vazio)"}' inválido.`,
      `Informe um dos valores aceitos: ${example}.`,
    );
  }
}

function normalizedDigits(
  errors: ValidationError[],
  campo: string,
  raw: string,
  expectedLength: number,
): string {
  if (!raw) {
    add(errors, campo, "Identificador obrigatório ausente.", `Informe exatamente ${expectedLength} dígitos numéricos, sem máscara.`);
    return "";
  }
  if (!/^\d+$/.test(raw)) {
    add(errors, campo, "O identificador deve conter somente dígitos, sem pontuação ou máscara.", `Informe exatamente ${expectedLength} dígitos numéricos, sem máscara.`);
    return "";
  }
  const digits = raw.replace(/\D/g, "");
  if (digits.length !== expectedLength) {
    add(errors, campo, `O identificador possui ${digits.length} dígitos; são exigidos ${expectedLength}.`, `Informe exatamente ${expectedLength} dígitos numéricos, sem máscara.`);
  }
  return digits;
}

function isRealIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function isRealMonth(value: string): boolean {
  if (!/^\d{4}-\d{2}$/.test(value)) return false;
  const month = Number(value.slice(5));
  return month >= 1 && month <= 12;
}

function validateIsoDate(
  errors: ValidationError[],
  campo: string,
  value: string,
  options?: { notFuture?: boolean },
): void {
  if (!value) {
    add(errors, campo, "Data obrigatória ausente.", "Informe a data no formato AAAA-MM-DD.");
    return;
  }
  if (!isRealIsoDate(value)) {
    add(errors, campo, `A data '${value}' não é uma data ISO real.`, "Use o formato AAAA-MM-DD; datas inexistentes como 2026-02-30 são rejeitadas.");
    return;
  }
  if (options?.notFuture && value > new Date().toISOString().slice(0, 10)) {
    add(errors, campo, `A data '${value}' está no futuro.`, "Informe uma data igual ou anterior ao dia atual do envio.");
  }
}

function validateMonth(
  errors: ValidationError[],
  campo: string,
  value: string,
): void {
  if (!value || !isRealMonth(value)) {
    add(errors, campo, `A competência '${value || "(vazia)"}' é inválida.`, "Use uma competência real no formato AAAA-MM.");
  }
}

function resolveOrigem(s2500: S2500Data | undefined, processForm: ProcessForm | undefined): string {
  return leadingCode(valueOf(
    s2500?.origemCode ?? s2500?.origem,
    processForm?.origemProcesso,
  ));
}

function resolveIndContr(s2500: S2500Data | undefined): string {
  if (s2500?.indContr) return s2500.indContr;
  if (s2500?.reconhecimentoVinculo === "S") return "N";
  if (s2500?.reconhecimentoVinculo === "N") return "S";
  return "N";
}

function resolveSimNao(direct: unknown, legacy: unknown): string {
  const value = valueOf(direct, legacy);
  return value === "S" || value === "N" ? value : value;
}

function validateMatricula(
  errors: ValidationError[],
  matricula: string,
  employees: EmployeeValidationRecord[],
  cpfTrab: string,
  employerNrInsc: string,
): void {
  if (!matricula) return;

  if (/^[\d.\-/\s]+$/.test(matricula)) {
    const digits = matricula.replace(/\D/g, "");
    if ((digits.length === 11 && digits === cpfTrab) || (digits.length === employerNrInsc.length && digits === employerNrInsc)) {
      add(errors, "Matrícula (matricula)", "A matrícula não pode ser um CPF/CNPJ mascarado ou o CPF do trabalhador.", "Informe a matrícula original existente no vínculo do trabalhador.");
    }
  }

  for (const employee of employees) {
    if (employee.matricula && matricula !== employee.matricula) {
      add(
        errors,
        "Matrícula (matricula)",
        `A matrícula informada não corresponde à matrícula cadastrada para ${employee.nome || "o trabalhador"}.`,
        `Use exatamente '${employee.matricula}' conforme o vínculo de admissão cadastrado.`,
      );
    }
  }
}

function validateCommon(
  errors: ValidationError[],
  data: S2500Data | S2501Data | undefined,
  employerRegistration: string,
  processForm: ProcessForm | undefined,
  employees: EmployeeValidationRecord[],
  environment: string,
): { cpfTrab: string; employerNrInsc: string; tpInsc: string } {
  const raw = data as Record<string, unknown> | undefined;
  const tpInsc = valueOf(raw?.tpInscEmpregador, "1");
  validateDomain(errors, "Tipo de inscrição (tpInsc)", tpInsc, DOMAINS.tpInsc, "1 (CNPJ) ou 2 (CPF)");

  const expectedEmployerLength = tpInsc === "2" ? 11 : 14;
  const employerNrInsc = normalizedDigits(errors, "Número de inscrição do empregador (nrInsc)", employerRegistration, expectedEmployerLength);

  const cpfTrabRaw = valueOf(
    raw?.cpfTrab,
    employees[0]?.cpf ?? processForm?.cpfReclamante,
  );
  const cpfTrab = normalizedDigits(errors, "CPF do trabalhador (cpfTrab)", cpfTrabRaw, 11);

  const tpAmb = environment === "producao" ? "1" : "2";
  validateDomain(errors, "Ambiente (tpAmb)", tpAmb, DOMAINS.tpAmb, "1, 2, 7, 8 ou 9");
  validateDomain(errors, "Indicativo de retificação (indRetif)", leadingCode(valueOf(raw?.indRetif, "1")), DOMAINS.indRetif, "1 ou 2");
  validateDomain(errors, "Processo de emissão (procEmi)", leadingCode(valueOf(raw?.procEmi, "1")), DOMAINS.procEmi, "1, 2, 3, 4 ou 22");

  return { cpfTrab, employerNrInsc, tpInsc };
}

export async function validateS2500Fields(
  s2500: S2500Data | undefined,
  employerRegistration: string,
  employees: EmployeeValidationRecord[],
  processForm: ProcessForm | undefined,
  environment: string,
): Promise<ValidationError[]> {
  const errors: ValidationError[] = [];
  const { cpfTrab, employerNrInsc } = validateCommon(errors, s2500, employerRegistration, processForm, employees, environment);
  const raw = s2500;
  const origem = resolveOrigem(raw, processForm);
  validateDomain(errors, "Origem do processo (origem)", origem, DOMAINS.origem, "1, 2 ou 3");

  const nrProc = valueOf(raw?.nrProc, processForm?.numeroProcesso);
  if (!nrProc || nrProc.trim().length < 5) {
    add(errors, "Número do processo (nrProcTrab)", "Número do processo trabalhista ausente ou muito curto.", "Informe o número do processo ou da conciliação.");
  } else {
    const nrProcSemFormatacao = nrProc.replace(/[.\-\/\s]/g, "");
    if (!/^\d+$/.test(nrProcSemFormatacao)) {
      add(
        errors,
        "Número do processo (nrProcTrab)",
        "O número do processo deve conter somente dígitos e a formatação usual (pontos, hífens, barras ou espaços).",
        "Remova letras e outros caracteres do número do processo.",
      );
    }
  }

  const dateValues: Array<[string, string, boolean?]> = [
    ["Data de nascimento (dtNascto)", valueOf(raw?.dtNascto, processForm?.dataNascimento)],
    ["Data de admissão original (dtAdmOrig)", valueOf(raw?.dtAdmOrig, employees[0]?.dataAdmissao ?? processForm?.dataAdmissao)],
    ["Data de admissão (dtAdm)", valueOf(raw?.dtAdm, employees[0]?.dataAdmissao ?? processForm?.dataAdmissao)],
    ["Data de desligamento (dtDeslig)", valueOf(raw?.dtDeslig, employees[0]?.dataDesligamento ?? processForm?.dataDesligamento)],
    ["Data da sentença (dtSent)", valueOf(raw?.dtSent, processForm?.dataSentencaHomologacao ?? processForm?.dataDecisao), true],
    ["Data do acordo (dtCCP)", valueOf(raw?.dtCCP, processForm?.dataConciliacao)],
    ["Data da remuneração (dtRemun)", valueOf(raw?.dtRemun, processForm?.dataAdmissao)],
  ];
  for (const [campo, value, notFuture] of dateValues) {
    if (value) validateIsoDate(errors, campo, value, { notFuture });
  }

  const indContr = resolveIndContr(raw);
  validateDomain(errors, "Indicador de contrato (indContr)", indContr, DOMAINS.simNao, "S ou N");
  for (const [campo, value] of [
    ["Indicador de reintegração (indReint)", resolveSimNao(raw?.indReint, raw?.reintegrado)],
    ["Indicador de categoria (indCateg)", resolveSimNao(raw?.indCateg, raw?.reconhCateg)],
    ["Indicador de natureza da atividade (indNatAtiv)", resolveSimNao(raw?.indNatAtiv, raw?.reconhNatAtiv)],
    ["Indicador de motivo de desligamento (indMotDeslig)", resolveSimNao(raw?.indMotDeslig, raw?.reconhMtvDeslig)],
  ] as Array<[string, string]>) {
    validateDomain(errors, campo, value, DOMAINS.simNao, "S ou N");
  }

  const tpContr = leadingCode(valueOf(raw?.tpContr, "1"));
  validateDomain(errors, "Tipo de contrato (tpContr)", tpContr, DOMAINS.tpContr, "1 a 9");
  const tpRegTrab = leadingCode(valueOf(raw?.tpRegTrab, "1"));
  const tpRegPrev = leadingCode(valueOf(raw?.tpRegPrev, "1"));
  validateDomain(errors, "Regime trabalhista (tpRegTrab)", tpRegTrab, DOMAINS.tpRegTrab, "1 ou 2");
  validateDomain(errors, "Regime previdenciário (tpRegPrev)", tpRegPrev, DOMAINS.tpRegPrev, "1, 2 ou 3");

  const matricula = valueOf(raw?.matricula, processForm?.matricula);
  validateMatricula(errors, matricula, employees, cpfTrab, employerNrInsc);
  if (indContr === "S" && !matricula) {
    add(errors, "Matrícula (matricula)", "A matrícula é obrigatória para vínculo já existente no eSocial (indContr=S).", "Selecione o vínculo cadastrado ou informe a matrícula original.");
  }

  const codCateg = valueOf(raw?.codCateg, processForm?.categoriaEmpregado);
  if (indContr === "N" && tpContr !== "6" && tpRegTrab === "1") {
    const salario = raw?.vrSalFx;
    if (salario === undefined || salario === null || String(salario).trim() === "" || !Number.isFinite(Number(salario)) || Number(salario) < 0) {
      add(errors, "Remuneração (vrSalFx)", "A remuneração é obrigatória para vínculo novo CLT.", "Informe um valor numérico não negativo para vrSalFx.");
    }
    validateDomain(errors, "Unidade da remuneração (undSalFixo)", leadingCode(valueOf(raw?.undSalFixo, "5")), DOMAINS.undSalFixo, "1 a 7");
  }
  if (indContr === "N" && tpContr !== "6" && !valueOf(raw?.dtAdm, employees[0]?.dataAdmissao ?? processForm?.dataAdmissao)) {
    add(errors, "Data de admissão (dtAdm)", "Data de admissão obrigatória para vínculo novo.", "Informe a data no formato AAAA-MM-DD.");
  }
  void codCateg;

  const iniProc = valueOf(raw?.iniProc, processForm?.competenciaInicial);
  const fimProc = valueOf(raw?.fimProc, processForm?.competenciaFinal);
  if (!iniProc) add(errors, "Competência inicial (compIni)", "Competência inicial ausente.", "Informe a competência no formato AAAA-MM.");
  else validateMonth(errors, "Competência inicial (compIni)", iniProc);
  if (!fimProc) add(errors, "Competência final (compFim)", "Competência final ausente.", "Informe a competência no formato AAAA-MM.");
  else validateMonth(errors, "Competência final (compFim)", fimProc);
  if (isRealMonth(iniProc) && isRealMonth(fimProc) && fimProc < iniProc) {
    add(errors, "Período do processo", "A competência final é anterior à competência inicial.", "Informe um intervalo cronológico válido.");
  }
  const indReperc = leadingCode(valueOf(raw?.repercussao, "9"));
  validateDomain(errors, "Repercussão (indReperc)", indReperc, DOMAINS.indReperc, "1, 2, 3, 4 ou 5");

  if (origem === "1" || origem === "3") {
    const dtSent = valueOf(raw?.dtSent, processForm?.dataSentencaHomologacao ?? processForm?.dataDecisao);
    if (!dtSent) add(errors, "Data da sentença (dtSent)", "Obrigatória para origem 1 ou 3.", "Informe a data no formato AAAA-MM-DD.");
    const uf = valueOf(raw?.ufVara, processForm?.uf).toUpperCase();
    if (!UFS.has(uf)) add(errors, "UF da vara (ufVara)", `UF '${uf || "(vazia)"}' inválida.`, "Selecione uma das 27 siglas oficiais de UF.");
    const codMunic = valueOf(raw?.codMunic, processForm?.codMunicipio);
    if (!/^\d{7}$/.test(codMunic)) {
      add(errors, "Município (codMunic)", "Código do município deve ter exatamente 7 dígitos.", "Selecione um município válido da tabela oficial do IBGE.");
    } else {
      try {
        const municipalities = await getIbgeMunicipios();
        const municipalityUf = municipalities.get(codMunic);
        if (!municipalityUf) {
          add(errors, "Município (codMunic)", `O código ${codMunic} não existe na tabela oficial do IBGE.`, "Selecione um município válido.");
        } else if (uf && municipalityUf !== uf) {
          add(errors, "Município/UF", `O município ${codMunic} pertence à UF ${municipalityUf}, não à UF ${uf}.`, "Selecione um município compatível com a UF da vara.");
        }
      } catch (error) {
        add(errors, "Tabela oficial de municípios", `Não foi possível consultar o IBGE: ${String(error)}.`, "Tente novamente quando o serviço oficial do IBGE estiver acessível.");
      }
    }
    if (!valueOf(raw?.idVara, processForm?.vara)) {
      add(errors, "Identificação da vara (idVara)", "Identificação da vara obrigatória para origem 1 ou 3.", "Informe a identificação da vara.");
    }
  }

  if (origem === "2") {
    if (!valueOf(raw?.dtCCP, processForm?.dataConciliacao)) {
      add(errors, "Data do acordo (dtCCP)", "Obrigatória para origem 2.", "Informe a data no formato AAAA-MM-DD.");
    }
    const tpCCP = leadingCode(valueOf(raw?.tpCCP, processForm?.ambitoConciliacao));
    validateDomain(errors, "Tipo de CCP (tpCCP)", tpCCP, DOMAINS.tpCCP, "1, 2 ou 3");
    if ((tpCCP === "2" || tpCCP === "3") && !valueOf(raw?.cnpjCCP, processForm?.cnpjSindicato)) {
      add(errors, "CNPJ da CCP/sindicato (cnpjCCP)", "Obrigatório quando tpCCP=2 ou tpCCP=3.", "Informe o CNPJ completo com 14 dígitos.");
    } else if (valueOf(raw?.cnpjCCP, processForm?.cnpjSindicato)) {
      normalizedDigits(errors, "CNPJ da CCP/sindicato (cnpjCCP)", valueOf(raw?.cnpjCCP, processForm?.cnpjSindicato), 14);
    }
  }

  return errors;
}

export async function validateS2501Fields(
  s2501: S2501Data | undefined,
  employerRegistration: string,
  employees: EmployeeValidationRecord[],
  processForm: ProcessForm | undefined,
  environment: string,
): Promise<ValidationError[]> {
  const errors: ValidationError[] = [];
  validateCommon(errors, s2501, employerRegistration, processForm, employees, environment);
  const raw = s2501;
  const nrProc = valueOf(raw?.nrProc, processForm?.numeroProcesso);
  if (!nrProc || nrProc.trim().length < 5) {
    add(errors, "Número do processo (nrProcTrab)", "Número do processo trabalhista ausente ou muito curto.", "Informe o número do processo ou da conciliação.");
  } else {
    const nrProcSemFormatacao = nrProc.replace(/[.\-\/\s]/g, "");
    if (!/^\d+$/.test(nrProcSemFormatacao)) {
      add(
        errors,
        "Número do processo (nrProcTrab)",
        "O número do processo deve conter somente dígitos e a formatação usual (pontos, hífens, barras ou espaços).",
        "Remova letras e outros caracteres do número do processo.",
      );
    }
  }
  validateMonth(errors, "Mês de pagamento (perApurPgto)", valueOf(raw?.dtPgto, ""));
  const cpf = valueOf(raw?.cpfTrab, employees[0]?.cpf ?? processForm?.cpfReclamante);
  if (!cpf) add(errors, "CPF do trabalhador (cpfTrab)", "CPF do trabalhador ausente.", "Informe o CPF do trabalhador.");

  const tributacoes = raw?.tributacoes;
  if (!tributacoes || tributacoes.length === 0) {
    add(errors, "Tributações (infoCRContrib)", "Nenhuma tributação informada.", "Informe ao menos uma linha com competência, código de receita e valor.");
  } else {
    for (const [index, row] of tributacoes.entries()) {
      const item = row as S2501TribRow;
      validateMonth(errors, `Tributação ${index + 1} (perRef)`, item.perRef);
      if (!item.codReceita || !/^\d+$/.test(String(item.codReceita))) {
        add(errors, `Tributação ${index + 1} (tpCR)`, "Código de receita inválido.", "Informe o código numérico da receita eSocial.");
      }
      const amount = Number(String(item.valor ?? "").replace(",", "."));
      if (!Number.isFinite(amount) || amount < 0) {
        add(errors, `Tributação ${index + 1} (vrCR)`, "Valor da contribuição inválido.", "Informe um valor numérico não negativo.");
      }
    }
  }
  return errors;
}

export function formatValidationError(errors: ValidationError[], eventType: string): string {
  return [
    `Não foi possível gerar o XML ${eventType} — ${errors.length} campo(s) com problema:`,
    "",
    ...errors.map((error, index) =>
      `${index + 1}. [${error.campo}]\n   Problema: ${error.mensagem}\n   Como corrigir: ${error.comoCorrigir}`,
    ),
  ].join("\n");
}