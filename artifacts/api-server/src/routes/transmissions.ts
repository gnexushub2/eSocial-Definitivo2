import { Router } from "express";
import { db, transmissionsTable, employeesTable, certificatesTable, processFormsTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import {
  GetTransmissionParams,
  GetTransmissionXmlParams,
  RetryTransmissionParams,
  ConsultarTransmissionParams,
} from "@workspace/api-zod";
import { generateS2500Xml, generateS2501Xml } from "../lib/esocial-xml.js";
import {
  validateS2500Fields as validateS2500FieldsStrict,
  validateS2501Fields as validateS2501FieldsStrict,
  formatValidationError as formatStrictValidationError,
} from "../lib/esocial-validation.js";
import {
  loadCert,
  signLoteXml,
  enviarLoteEventos,
  consultarLoteEventos,
  isEsocialTransportError,
} from "../lib/esocial-send.js";
import type { Employee } from "@workspace/db";

const router = Router();

class EsocialEndpointUnavailableError extends Error {
  readonly endpointUnavailable = true;
}

class EsocialReceiptPendingError extends Error {
  readonly transmissionPending = true;
}

function isProductionEnvironment(ambiente: string): boolean {
  return ambiente === "producao";
}

function hasProductionConfirmation(value: unknown): boolean {
  return value === true;
}

function assertTransmissionEnvironment(
  ambiente: unknown,
  productionConfirmed: unknown,
): string | null {
  if (ambiente !== "homologacao" && ambiente !== "producao") {
    return "Ambiente inválido. Use exatamente homologacao ou producao.";
  }
  if (isProductionEnvironment(ambiente) && !hasProductionConfirmation(productionConfirmed)) {
    return (
      "Transmissão em produção bloqueada: é obrigatória a confirmação explícita " +
      "de que o evento será enviado ao eSocial real."
    );
  }
  return null;
}

function readProductionConfirmation(extraData: string | null): boolean {
  if (!extraData) return false;
  try {
    const parsed = JSON.parse(extraData) as { productionConfirmed?: unknown };
    return hasProductionConfirmation(parsed.productionConfirmed);
  } catch {
    return false;
  }
}

function responseHasTagValue(response: string, tagNames: string[], expected?: string): boolean {
  const names = tagNames.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const valuePattern = expected ? `\\s*${expected}\\s*` : "\\s*[^<]+?\\s*";
  return new RegExp(
    `<(?:[\\w.-]+:)?(?:${names})\\b[^>]*>${valuePattern}</(?:[\\w.-]+:)?(?:${names})>`,
    "i",
  ).test(response);
}

async function hasConfirmedHomologation(): Promise<boolean> {
  const homologations = await db
    .select({
      consultaStatus: transmissionsTable.consultaStatus,
      consultaResponse: transmissionsTable.consultaResponse,
    })
    .from(transmissionsTable)
    .where(eq(transmissionsTable.ambiente, "homologacao"));

  return homologations.some((row) => {
    const response = row.consultaResponse ?? "";
    const hasCstat201 = responseHasTagValue(response, ["cStat", "cdResposta"], "201");
    const hasReceipt = responseHasTagValue(response, ["nrRec", "nrRecibo"]);
    return row.consultaStatus === "processado" && hasCstat201 && hasReceipt;
  });
}

async function productionReadinessError(): Promise<string | null> {
  if (await hasConfirmedHomologation()) return null;
  return (
    "Produção bloqueada: ainda não há comprovante de homologação com cStat/cdResposta=201 " +
    "e nrRec/nrRecibo na resposta da consulta. Conclua e consulte um lote em homologação antes de transmitir dados reais."
  );
}

function formatTransmission(t: typeof transmissionsTable.$inferSelect) {
  let emissionData: {
    s2500?: { procEmi?: unknown; verProc?: unknown } | null;
    s2501?: { procEmi?: unknown; verProc?: unknown } | null;
  } = {};
  try {
    if (t.extraData) emissionData = JSON.parse(t.extraData) as typeof emissionData;
  } catch {
    // Dados auxiliares antigos ou inválidos não devem impedir a consulta da transmissão.
  }
  const s2500 = emissionData.s2500;
  const s2501 = emissionData.s2501;

  return {
    id: t.id,
    cnpjEmpregador: t.cnpjEmpregador,
    ambiente: t.ambiente,
    status: t.status,
    eventType: t.eventType,
    employeeCount: t.employeeCount,
    protocoloEsocial: t.protocoloEsocial ?? null,
    errorMessage: t.errorMessage ?? null,
    consultaStatus: t.consultaStatus ?? null,
    consultaAt: t.consultaAt ? t.consultaAt.toISOString() : null,
    formId: t.formId ?? null,
    createdAt: t.createdAt.toISOString(),
    sentAt: t.sentAt ? t.sentAt.toISOString() : null,
    finalizedBy: t.finalizedBy ?? null,
    procEmiS2500: s2500?.procEmi != null ? String(s2500.procEmi) : null,
    verProcS2500: s2500?.verProc != null ? String(s2500.verProc) : null,
    procEmiS2501: s2501?.procEmi != null ? String(s2501.procEmi) : null,
    verProcS2501: s2501?.verProc != null ? String(s2501.verProc) : null,
  };
}

function formatEsocialResponse(response: string): string {
  return response.length > 8_000
    ? `${response.slice(0, 8_000)}\n[resposta do eSocial truncada]`
    : response;
}

function formatEmployee(emp: typeof employeesTable.$inferSelect) {
  return {
    id: emp.id,
    cliente: emp.cliente ?? null,
    nome: emp.nome,
    cpf: emp.cpf,
    matricula: emp.matricula,
    dataAdmissao: emp.dataAdmissao,
    dataDesligamento: emp.dataDesligamento,
    motivoDesligamento: emp.motivoDesligamento,
    cargo: emp.cargo,
    salario: Number(emp.salario),
    avisosPrevios: emp.avisosPrevios ?? null,
    fgtsValor: emp.fgtsValor != null ? Number(emp.fgtsValor) : null,
    fgtsMes: emp.fgtsMes ?? null,
    transmissionId: emp.transmissionId ?? null,
    createdAt: emp.createdAt.toISOString(),
  };
}

function buildVirtualEmployee(form: typeof processFormsTable.$inferSelect): Employee {
  return {
    id: 0,
    cliente: form.cliente ?? null,
    nome: form.nomeReclamante,
    cpf: form.cpfReclamante,
    matricula: "",
    dataAdmissao: form.dataAdmissao ?? "",
    dataDesligamento: form.dataDesligamento ?? "",
    motivoDesligamento: form.motivoDesligamento ?? "99",
    cargo: "",
    salario: form.remuneracaoBase
      ? (parseFloat(form.remuneracaoBase.replace(",", ".")) as unknown as string)
      : ("0" as unknown as string),
    avisosPrevios: null,
    fgtsValor: null,
    fgtsMes: null,
    transmissionId: null,
    createdAt: form.createdAt,
  } as unknown as Employee;
}

// ─── Enrichment helper ───────────────────────────────────────────────────────
// Converts processForm fields into the canonical s2500 payload fields so the
// same code path is used both for pre-creation validation and for doTransmit.

function toMonthRef(v: string): string {
  if (!v) return v;
  if (/^\d{4}-\d{2}$/.test(v)) return v;             // already AAAA-MM
  if (/^\d{2}\/\d{4}$/.test(v)) {                    // MM/AAAA → AAAA-MM
    const [m, y] = v.split("/"); return `${y}-${m}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v.slice(0, 7); // AAAA-MM-DD → AAAA-MM
  return v;
}

function enrichS2500FromProcessForm(
  s2500Raw: Record<string, unknown> | null | undefined,
  pf: typeof processFormsTable.$inferSelect,
): Record<string, unknown> {
  const s = { ...(s2500Raw ?? {}) } as Record<string, unknown>;
  const simNao = (v: string | null | undefined): string => (v === "Sim" ? "S" : "N");

  if (!s.dtNascto && pf.dataNascimento) s.dtNascto = pf.dataNascimento;
  if (!s.nis && pf.nisPis) s.nis = pf.nisPis;
  if (!s.matricula && pf.matricula) s.matricula = pf.matricula;
  if (!s.codMunic && pf.codMunicipio) s.codMunic = pf.codMunicipio;
  if (!s.ufVara && pf.uf) s.ufVara = pf.uf;
  if (!s.idVara && pf.vara) s.idVara = pf.vara;
  if (!s.dtSent && pf.dataSentencaHomologacao) s.dtSent = pf.dataSentencaHomologacao;
  if (!s.dtSent && pf.dataDecisao) s.dtSent = pf.dataDecisao;

  if (!s.repercussao && pf.repercussaoProcesso) {
    const m = String(pf.repercussaoProcesso).match(/^(\d+)/);
    s.repercussao = m ? m[1] : String(pf.repercussaoProcesso);
  }

  if (!s.indReint) s.indReint = simNao(pf.reintegracao);
  if (!s.indCateg) s.indCateg = simNao(pf.reconhecimentoCategoria);

  // Competências: MM/AAAA → AAAA-MM
  if (!s.iniProc && pf.competenciaInicial) s.iniProc = toMonthRef(pf.competenciaInicial);
  if (!s.fimProc && pf.competenciaFinal)   s.fimProc = toMonthRef(pf.competenciaFinal);
  if (s.iniProc) s.iniProc = toMonthRef(String(s.iniProc));
  if (s.fimProc) s.fimProc = toMonthRef(String(s.fimProc));

  if (!s.tpRegTrab && pf.regimeTrabalhista) {
    const m: Record<string, string> = { CLT: "1", Estatutário: "2", "Legislação especial": "3" };
    s.tpRegTrab = m[pf.regimeTrabalhista] ?? "1";
  }
  if (!s.tpRegPrev && pf.regimePrevidenciario) {
    const m: Record<string, string> = { RGPS: "1", RPPS: "2" };
    s.tpRegPrev = m[pf.regimePrevidenciario] ?? "1";
  }

  if (!s.tpContr && pf.tipoContrato) {
    const codeMatch = String(pf.tipoContrato).match(/^([1-9])[\s\-—]/);
    if (codeMatch) {
      s.tpContr = codeMatch[1];
    } else if (/^[1-9]$/.test(String(pf.tipoContrato))) {
      s.tpContr = String(pf.tipoContrato);
    } else {
      const legacy: Record<string, string> = {
        "Empregado": "1", "CLT": "1", "Empregado geral": "1",
        "Doméstico": "1", "Trabalho temporário": "1", "Aprendiz": "1",
        "Avulso portuário": "1", "Avulso não portuário": "1",
        "Trabalhador intermitente": "1", "Trabalhador rural": "1",
        "Contribuinte individual": "6", "Contrib. Individual": "6",
        "Diretor": "6",
      };
      s.tpContr = legacy[pf.tipoContrato] ?? "1";
    }
  }

  if (!s.vrSalFx && pf.remuneracaoBase) {
    const salStr = String(pf.remuneracaoBase).replace(/\./g, "").replace(",", ".");
    const salVal = parseFloat(salStr);
    if (!isNaN(salVal) && salVal >= 0) {
      s.vrSalFx = salVal;
      if (!s.undSalFixo) s.undSalFixo = "5";
    }
  }
  if (!s.dtRemun && pf.dataAdmissao) s.dtRemun = pf.dataAdmissao;

  if (!s.dtCCP && pf.dataConciliacao) s.dtCCP = pf.dataConciliacao;
  if (!s.tpCCP && pf.ambitoConciliacao) {
    const tpMap: Record<string, string> = {
      "Empresa": "1", "empresa": "1",
      "Sindicato": "2", "sindicato": "2",
      "NINTER": "3", "ninter": "3",
    };
    s.tpCCP = tpMap[String(pf.ambitoConciliacao)] ?? "1";
  }

  return s;
}

// ─── Validation helpers ──────────────────────────────────────────────────────

interface ValidationError {
  campo: string;
  mensagem: string;
  comoCorrigir: string;
}

function validateS2500Fields(
  s2500: Record<string, unknown> | undefined,
  employees: { cpf: string; nome: string; dataAdmissao: string; dataDesligamento: string }[],
  processForm: typeof processFormsTable.$inferSelect | undefined,
): ValidationError[] {
  const erros: ValidationError[] = [];

  // CPF do trabalhador
  const cpfTrab = (s2500?.cpfTrab as string | undefined) ?? employees[0]?.cpf ?? processForm?.cpfReclamante;
  if (!cpfTrab || cpfTrab.replace(/\D/g, "").length !== 11) {
    erros.push({
      campo: "CPF do Trabalhador",
      mensagem: "CPF do trabalhador ausente ou inválido.",
      comoCorrigir: "Verifique se o funcionário possui CPF válido (11 dígitos) cadastrado, ou informe cpfTrab no payload do evento S-2500.",
    });
  }

  // Número do processo trabalhista
  const nrProc = (s2500?.nrProc as string | undefined) ?? processForm?.numeroProcesso;
  if (!nrProc || nrProc.trim().length < 5) {
    erros.push({
      campo: "Número do Processo (nrProcTrab)",
      mensagem: "Número do processo trabalhista ausente ou muito curto.",
      comoCorrigir: "Informe o número do processo judicial/administrativo (ex: 1234567-89.2023.5.02.0001) no campo 'nrProc' do evento S-2500, ou no formulário do processo.",
    });
  }

  // Origem do processo
  const origem = (s2500?.origemCode as string | undefined) ?? (s2500?.origem as string | undefined) ?? processForm?.origemProcesso;
  const origemCodes = ["1", "2", "3"];
  const origemResolvida = !origem ? "1" : /^[1-3]$/.test(String(origem)) ? String(origem) : /^([1-3])[\s\-—]/.exec(String(origem))?.[1];
  if (origemResolvida && !origemCodes.includes(origemResolvida)) {
    erros.push({
      campo: "Origem do Processo (origem)",
      mensagem: `Origem '${origem}' não é válida. Os valores aceitos são: 1=Decisão judicial (Trabalhista), 2=Acordo extrajudicial (CCP/NINTER), 3=Decisão judicial (Outros).`,
      comoCorrigir: "Corrija o campo 'origem' no formulário do processo para um dos valores: '1 — Decisão judicial (Trabalhista)', '2 — Acordo extrajudicial', ou '3 — Decisão judicial (Outros)'.",
    });
  }

  // Para origem 1 ou 3: campos do processo judicial
  const origNum = parseInt(origemResolvida ?? "1", 10);
  if (origNum === 1 || origNum === 3) {
    const dtSent = (s2500?.dtSent as string | undefined) ?? processForm?.dataSentencaHomologacao ?? processForm?.dataDecisao;
    if (!dtSent) {
      erros.push({
        campo: "Data da Sentença (dtSent)",
        mensagem: "Data da sentença/homologação é obrigatória para processos judiciais (origem 1 ou 3).",
        comoCorrigir: "Preencha o campo 'Data da Sentença/Homologação' ou 'Data da Decisão' no formulário do processo.",
      });
    }
    const ufVara = (s2500?.ufVara as string | undefined) ?? processForm?.uf;
    if (!ufVara) {
      erros.push({
        campo: "UF da Vara (ufVara)",
        mensagem: "UF da vara trabalhista é obrigatória para processos judiciais.",
        comoCorrigir: "Preencha o campo 'UF da Vara' no formulário do processo.",
      });
    }
    const codMunic = (s2500?.codMunic as string | undefined) ?? processForm?.codMunicipio;
    if (!codMunic) {
      erros.push({
        campo: "Código do Município (codMunic)",
        mensagem: "Código IBGE do município é obrigatório para processos judiciais.",
        comoCorrigir: "Preencha o campo 'Município' no formulário do processo (código IBGE de 7 dígitos).",
      });
    }
    const idVara = (s2500?.idVara as string | undefined) ?? processForm?.vara;
    if (!idVara) {
      erros.push({
        campo: "Identificação da Vara (idVara)",
        mensagem: "Número/identificação da vara trabalhista é obrigatório para processos judiciais.",
        comoCorrigir: "Preencha o campo 'Vara' no formulário do processo.",
      });
    }
  }

  // Para origem 2: campos CCP/NINTER
  if (origNum === 2) {
    const dtCCP = (s2500?.dtCCP as string | undefined) ?? processForm?.dataConciliacao;
    if (!dtCCP) {
      erros.push({
        campo: "Data da Conciliação (dtCCP)",
        mensagem: "Data da celebração do acordo CCP/NINTER é obrigatória para processos extrajudiciais (origem 2).",
        comoCorrigir: "Preencha o campo 'Data da Conciliação' no formulário do processo.",
      });
    }
    const tpCCP = (s2500?.tpCCP as string | undefined) ?? processForm?.ambitoConciliacao;
    if (!tpCCP) {
      erros.push({
        campo: "Tipo de CCP (tpCCP)",
        mensagem: "Tipo da CCP/NINTER é obrigatório para processos extrajudiciais.",
        comoCorrigir: "Preencha o campo 'Âmbito da Conciliação' no formulário do processo (Empresa, Sindicato ou NINTER).",
      });
    }
  }

  // Período do processo (compIni/compFim)
  const iniProc = (s2500?.iniProc as string | undefined) ?? processForm?.competenciaInicial;
  const fimProc = (s2500?.fimProc as string | undefined) ?? processForm?.competenciaFinal;
  if (!iniProc || !fimProc) {
    erros.push({
      campo: "Período do Processo (iniProc/fimProc)",
      mensagem: `Competência ${!iniProc ? "inicial" : "final"} do período do processo está ausente.`,
      comoCorrigir: "Preencha os campos 'Competência Inicial' e 'Competência Final' no formulário do processo (formato MM/AAAA).",
    });
  }

  return erros;
}

function validateS2501Fields(
  s2501: Record<string, unknown> | undefined,
  employees: { cpf: string }[],
  processForm: typeof processFormsTable.$inferSelect | undefined,
): ValidationError[] {
  const erros: ValidationError[] = [];

  // CPF do trabalhador
  const cpfTrab = (s2501?.cpfTrab as string | undefined) ?? employees[0]?.cpf ?? processForm?.cpfReclamante;
  if (!cpfTrab || cpfTrab.replace(/\D/g, "").length !== 11) {
    erros.push({
      campo: "CPF do Trabalhador",
      mensagem: "CPF do trabalhador ausente ou inválido no evento S-2501.",
      comoCorrigir: "Verifique se o funcionário possui CPF válido (11 dígitos) cadastrado.",
    });
  }

  // Número do processo
  const nrProc = (s2501?.nrProc as string | undefined) ?? processForm?.numeroProcesso;
  if (!nrProc || nrProc.trim().length < 5) {
    erros.push({
      campo: "Número do Processo (nrProc)",
      mensagem: "Número do processo trabalhista ausente no evento S-2501.",
      comoCorrigir: "Informe o número do processo no campo 'nrProc' do evento S-2501, ou no formulário do processo.",
    });
  }

  // Tributações (infoCRContrib) — necessárias para o S-2501 ter conteúdo útil
  const tributacoes = s2501?.tributacoes as unknown[] | undefined;
  if (!tributacoes || tributacoes.length === 0) {
    erros.push({
      campo: "Tributações (tributacoes/infoCRContrib)",
      mensagem: "Nenhuma tributação informada no evento S-2501. O evento S-2501 requer ao menos uma linha de contribuição previdenciária (infoCRContrib).",
      comoCorrigir: "Preencha a tabela de tributações no formulário de transmissão com: período de referência, código de receita e valor da contribuição.",
    });
  }

  return erros;
}

function formatValidationError(erros: ValidationError[], eventType: string): string {
  const linhas = [
    `❌ Não foi possível gerar o XML ${eventType} — ${erros.length} campo(s) com problema:`,
    "",
    ...erros.map((e, i) =>
      `${i + 1}. [${e.campo}]\n   Problema: ${e.mensagem}\n   Como corrigir: ${e.comoCorrigir}`,
    ),
  ];
  return linhas.join("\n");
}

async function doTransmit(transmissionId: number): Promise<void> {
  const [tx] = await db
    .select()
    .from(transmissionsTable)
    .where(eq(transmissionsTable.id, transmissionId));
  if (!tx) return;

  let employees = await db
    .select()
    .from(employeesTable)
    .where(eq(employeesTable.transmissionId, transmissionId));

  let extraData: {
    s2500?: Record<string, unknown>;
    s2501?: Record<string, unknown>;
    processForm?: typeof processFormsTable.$inferSelect;
  } = {};
  try {
    if (tx.extraData) extraData = JSON.parse(tx.extraData);
  } catch {
    /* ignore */
  }

  if (employees.length === 0 && extraData.processForm) {
    employees = [buildVirtualEmployee(extraData.processForm)] as unknown as typeof employees;
  }

  // ─── Enrich s2500 from processForm when direct fields are absent ───────────
  if (extraData.processForm && (tx.eventType === "S2500" || tx.eventType === "S2500_S2501")) {
    extraData.s2500 = enrichS2500FromProcessForm(extraData.s2500, extraData.processForm);
  }

  try {
    // ─── Pre-flight validation ────────────────────────────────────────────────
    const allValidationErrors: string[] = [];

    if (tx.eventType === "S2500" || tx.eventType === "S2500_S2501") {
      const erros = await validateS2500FieldsStrict(
        extraData.s2500 as Parameters<typeof validateS2500FieldsStrict>[0],
        tx.cnpjEmpregador,
        employees.map(e => ({
          cpf: e.cpf,
          nome: e.nome,
          matricula: e.matricula,
          dataAdmissao: e.dataAdmissao,
          dataDesligamento: e.dataDesligamento,
        })),
        extraData.processForm ?? undefined,
        tx.ambiente,
      );
      if (erros.length > 0) {
        allValidationErrors.push(formatStrictValidationError(erros, "S-2500"));
      }
    }

    if (tx.eventType === "S2501" || tx.eventType === "S2500_S2501") {
      const erros = await validateS2501FieldsStrict(
        extraData.s2501 as Parameters<typeof validateS2501FieldsStrict>[0],
        tx.cnpjEmpregador,
        employees.map(e => ({
          cpf: e.cpf,
          nome: e.nome,
          matricula: e.matricula,
          dataAdmissao: e.dataAdmissao,
          dataDesligamento: e.dataDesligamento,
        })),
        extraData.processForm ?? undefined,
        tx.ambiente,
      );
      if (erros.length > 0) {
        allValidationErrors.push(formatStrictValidationError(erros, "S-2501"));
      }
    }

    if (allValidationErrors.length > 0) {
      await db
        .update(transmissionsTable)
        .set({
          status: "error",
          errorMessage: allValidationErrors.join("\n\n"),
        })
        .where(eq(transmissionsTable.id, transmissionId));
      return;
    }

    let xmlS2500: string | null = null;
    let xmlS2501: string | null = null;

    // Load certificate first so cpf do procurador está disponível para os geradores de XML
    let certRow: typeof certificatesTable.$inferSelect | undefined;
    if (tx.certificateId) {
      const [found] = await db
        .select()
        .from(certificatesTable)
        .where(eq(certificatesTable.id, tx.certificateId));
      certRow = found;
    }

    // CPF do procurador (pessoa física) — usado em <ideTransmissor> quando presente
    const cpfTransmissor = certRow?.cpf ?? undefined;

    if (tx.eventType === "S2500" || tx.eventType === "S2500_S2501") {
      xmlS2500 = generateS2500Xml(
        tx,
        employees,
        extraData.s2500 as Parameters<typeof generateS2500Xml>[2],
        cpfTransmissor,
      );
    }
    if (tx.eventType === "S2501" || tx.eventType === "S2500_S2501") {
      xmlS2501 = generateS2501Xml(
        tx,
        employees,
        extraData.s2501 as Parameters<typeof generateS2501Xml>[2],
        cpfTransmissor,
      );
    }

    // Sign and send only when a certificate is available
    let protocoloS2500: string | null = null;
    let protocoloS2501: string | null = null;
    let xmlAssinadoS2500: string | null = null;
    let xmlAssinadoS2501: string | null = null;

    if (certRow) {
      const certInfo = loadCert(certRow.pfxBase64, certRow.password);

      if (xmlS2500) {
        try {
          xmlAssinadoS2500 = signLoteXml(xmlS2500, certInfo);
        } catch (signErr) {
          // Salva o XML bruto antes de lançar — para o usuário conseguir baixar
          await db.update(transmissionsTable).set({ xmlS2500 }).where(eq(transmissionsTable.id, transmissionId));
          throw new Error(
            `Erro ao assinar XML S-2500: ${String(signErr)}\n` +
            "Como corrigir: verifique se o certificado digital (.pfx) é válido, não está expirado e foi carregado corretamente.",
          );
        }

        let envioResult: { protocolo: string | null; cdResposta: string | null; response: string };
        try {
          envioResult = await enviarLoteEventos(xmlAssinadoS2500, certInfo, tx.ambiente);
        } catch (envioErr) {
          // Salva o XML gerado/assinado antes de lançar — envio de rede falhou,
          // mas o XML está correto e pode ser baixado e enviado manualmente.
          await db.update(transmissionsTable).set({
            xmlS2500,
            xmlAssinadoS2500,
          }).where(eq(transmissionsTable.id, transmissionId));

          const rawErr = String(envioErr);
          if (isEsocialTransportError(envioErr)) {
            throw new EsocialEndpointUnavailableError(
              `Não foi possível acessar o webservice eSocial (${tx.ambiente}). ` +
              "O XML assinado foi salvo e pode ser baixado nesta tela. " +
              "Para transmitir, publique a aplicação (deploy) ou use o ambiente de homologação para testes.",
            );
          }

          throw new Error(
            `Erro ao enviar lote S-2500 ao webservice eSocial: ${rawErr}\n` +
            "Como corrigir: verifique a conectividade de rede, o ambiente (homologação/produção) e se o certificado está autorizado para esse empregador.",
          );
        }

        protocoloS2500 = envioResult.protocolo;

        // Verificar se o eSocial retornou rejeição na resposta SOAP
        if (!protocoloS2500 && envioResult.response) {
          const cdResp = envioResult.cdResposta;
          const dscResp = envioResult.response.match(/<dscResposta>([^<]+)<\/dscResposta>/)?.[1];
          const loteRecebido = cdResp === "201" || cdResp === "202" || cdResp === "203";
          if (cdResp && !loteRecebido) {
            await db.update(transmissionsTable).set({ xmlS2500, xmlAssinadoS2500 }).where(eq(transmissionsTable.id, transmissionId));
            throw new Error(
              `eSocial rejeitou o lote S-2500 (código ${cdResp}): ${dscResp ?? "sem descrição"}.\n` +
              "Como corrigir: revise os dados do evento, especialmente campos obrigatórios e formatos de data/CNPJ/CPF.",
            );
          }

          // Sem protocoloEnvio não existe confirmação de recepção, mesmo que
          // o HTTP/SOAP tenha respondido. Nunca marcar como enviado nesse caso.
          await db.update(transmissionsTable).set({
            xmlS2500,
            xmlAssinadoS2500,
            errorMessage:
              `O eSocial respondeu, mas não retornou o protocoloEnvio. ` +
              `O lote não foi confirmado como recebido${cdResp ? ` (código ${cdResp})` : ""}.\n` +
              `Resposta bruta:\n${formatEsocialResponse(envioResult.response)}`,
          }).where(eq(transmissionsTable.id, transmissionId));
          throw new EsocialReceiptPendingError(
            "O eSocial não retornou o protocolo de recepção. O XML assinado foi salvo e o lote permanece pendente.",
          );
        }
      }

      if (xmlS2501) {
        try {
          xmlAssinadoS2501 = signLoteXml(xmlS2501, certInfo);
        } catch (signErr) {
          await db.update(transmissionsTable).set({ xmlS2500, xmlS2501, xmlAssinadoS2500 }).where(eq(transmissionsTable.id, transmissionId));
          throw new Error(
            `Erro ao assinar XML S-2501: ${String(signErr)}\n` +
            "Como corrigir: verifique se o certificado digital (.pfx) é válido e não está expirado.",
          );
        }

        let envioResult: { protocolo: string | null; cdResposta: string | null; response: string };
        try {
          envioResult = await enviarLoteEventos(xmlAssinadoS2501, certInfo, tx.ambiente);
        } catch (envioErr) {
          await db.update(transmissionsTable).set({
            xmlS2500, xmlS2501, xmlAssinadoS2500, xmlAssinadoS2501,
          }).where(eq(transmissionsTable.id, transmissionId));

          const rawErr = String(envioErr);
          if (isEsocialTransportError(envioErr)) {
            throw new EsocialEndpointUnavailableError(
              `Não foi possível acessar o webservice eSocial (${tx.ambiente}). ` +
              "Os XMLs assinados foram salvos e podem ser baixados nesta tela. " +
              "Para transmitir, publique a aplicação (deploy) ou use o ambiente de homologação para testes.",
            );
          }

          throw new Error(
            `Erro ao enviar lote S-2501 ao webservice eSocial: ${rawErr}\n` +
            "Como corrigir: verifique a conectividade de rede e o ambiente (homologação/produção).",
          );
        }

        protocoloS2501 = envioResult.protocolo;

        if (!protocoloS2501 && envioResult.response) {
          const cdResp = envioResult.cdResposta;
          const dscResp = envioResult.response.match(/<dscResposta>([^<]+)<\/dscResposta>/)?.[1];
          const loteRecebido = cdResp === "201" || cdResp === "202" || cdResp === "203";
          if (cdResp && !loteRecebido) {
            await db.update(transmissionsTable).set({ xmlS2500, xmlS2501, xmlAssinadoS2500, xmlAssinadoS2501 }).where(eq(transmissionsTable.id, transmissionId));
            throw new Error(
              `eSocial rejeitou o lote S-2501 (código ${cdResp}): ${dscResp ?? "sem descrição"}.\n` +
              "Como corrigir: revise as tributações informadas e os dados do evento.",
            );
          }

          await db.update(transmissionsTable).set({
            xmlS2500,
            xmlS2501,
            xmlAssinadoS2500,
            xmlAssinadoS2501,
            errorMessage:
              `O eSocial respondeu, mas não retornou o protocoloEnvio. ` +
              `O lote não foi confirmado como recebido${cdResp ? ` (código ${cdResp})` : ""}.\n` +
              `Resposta bruta:\n${formatEsocialResponse(envioResult.response)}`,
          }).where(eq(transmissionsTable.id, transmissionId));
          throw new EsocialReceiptPendingError(
            "O eSocial não retornou o protocolo de recepção. Os XMLs assinados foram salvos e o lote permanece pendente.",
          );
        }
      }
    }

    // Use S-2500 protocol as the primary protocol (or S-2501 if only S-2501).
    // A certificate only proves that the XML was signed; the eSocial protocol
    // is the required proof that the lot was actually received.
    const protocolo = protocoloS2500 ?? protocoloS2501;
    const finalStatus = protocolo ? "sent" : "xml_generated";

    await db
      .update(transmissionsTable)
      .set({
        status: finalStatus,
        xmlS2500,
        xmlS2501,
        xmlAssinadoS2500,
        xmlAssinadoS2501,
        protocoloEsocial: protocolo,
        sentAt: protocolo ? new Date() : null,
      })
      .where(eq(transmissionsTable.id, transmissionId));
  } catch (err) {
    // Preserve the full error message (may be multi-line with "Como corrigir" guidance)
    const errMsg = err instanceof Error ? err.message : String(err);
    const endpointUnavailable =
      err instanceof EsocialEndpointUnavailableError ||
      (err as { endpointUnavailable?: boolean })?.endpointUnavailable === true;
    const transmissionPending =
      err instanceof EsocialReceiptPendingError ||
      (err as { transmissionPending?: boolean })?.transmissionPending === true;
    await db
      .update(transmissionsTable)
      .set({
        // O XML já foi gerado e assinado. Uma indisponibilidade de DNS/rede
        // não deve transformar esse resultado em erro de validação ou apagar
        // a possibilidade de retransmitir depois.
        status: endpointUnavailable || transmissionPending ? "xml_generated" : "error",
        // A resposta bruta já foi salva antes da exceção de pendência.
        // undefined mantém o diagnóstico salvo no update anterior.
        errorMessage: transmissionPending ? undefined : errMsg,
      })
      .where(eq(transmissionsTable.id, transmissionId));
  }
}

// ─── List transmissions ────────────────────────────────────────────────────
router.get("/transmissions", async (_req, res): Promise<void> => {
  const txs = await db
    .select()
    .from(transmissionsTable)
    .orderBy(transmissionsTable.createdAt);
  res.json(txs.map(formatTransmission));
});

// ─── Create transmission ───────────────────────────────────────────────────
router.post("/transmissions", async (req, res): Promise<void> => {
  const body = req.body as {
    cnpjEmpregador?: string;
    ambiente?: string;
    productionConfirmed?: boolean;
    eventType?: string;
    employeeIds?: number[];
    certificateId?: number;
    formId?: number;
    s2500?: Record<string, unknown>;
    s2501?: Record<string, unknown>;
  };

  const {
    cnpjEmpregador,
    ambiente,
    productionConfirmed,
    eventType,
    certificateId,
    formId,
    s2500,
    s2501,
  } = body;
  const employeeIds = body.employeeIds ?? [];

  if (!cnpjEmpregador || !ambiente || !eventType) {
    res.status(400).json({
      error: "Campos obrigatórios: cnpjEmpregador, ambiente, eventType",
    });
    return;
  }

  const environmentError = assertTransmissionEnvironment(ambiente, productionConfirmed);
  if (environmentError) {
    res.status(400).json({ error: environmentError });
    return;
  }
  if (isProductionEnvironment(ambiente)) {
    const readinessError = await productionReadinessError();
    if (readinessError) {
      res.status(409).json({ error: readinessError });
      return;
    }
  }

  // Certificate is optional — when provided it must exist
  if (certificateId) {
    const [found] = await db
      .select()
      .from(certificatesTable)
      .where(eq(certificatesTable.id, certificateId));
    if (!found) {
      res.status(400).json({ error: "Certificado não encontrado" });
      return;
    }
  }

  let processForm: typeof processFormsTable.$inferSelect | undefined;
  if (formId) {
    const [pf] = await db
      .select()
      .from(processFormsTable)
      .where(eq(processFormsTable.id, formId));
    processForm = pf;
  }

  // Allow direct escrituração when cpfTrab is provided directly in the event data
  const hasDirectWorker = !!(s2500?.cpfTrab || s2501?.cpfTrab);
  if (employeeIds.length === 0 && !processForm && !hasDirectWorker) {
    res.status(400).json({
      error: "É necessário informar colaboradores, um formulário de processo ou cpfTrab no payload do evento",
    });
    return;
  }

  let employees: typeof employeesTable.$inferSelect[] = [];
  if (employeeIds.length > 0) {
    employees = await db
      .select()
      .from(employeesTable)
      .where(inArray(employeesTable.id, employeeIds));
  }

  // ─── Pre-creation validation ────────────────────────────────────────────
  // Run strict eSocial validation BEFORE inserting the record so that invalid
  // transmissions are rejected synchronously with a 422 instead of being
  // persisted as status="processing" only to immediately flip to status="error".

  // Build the virtual employee list the same way doTransmit does
  const validationEmployees: Parameters<typeof validateS2500FieldsStrict>[2] =
    employees.length > 0
      ? employees.map(e => ({
          cpf: e.cpf, nome: e.nome, matricula: e.matricula,
          dataAdmissao: e.dataAdmissao, dataDesligamento: e.dataDesligamento,
        }))
      : processForm
        ? [{ cpf: processForm.cpfReclamante, nome: processForm.nomeReclamante,
             matricula: "", dataAdmissao: processForm.dataAdmissao ?? "",
             dataDesligamento: processForm.dataDesligamento ?? "" }]
        : [];

  // Enrich s2500 with processForm data (same logic as doTransmit)
  const enrichedS2500 = processForm && (eventType === "S2500" || eventType === "S2500_S2501")
    ? enrichS2500FromProcessForm(s2500 ?? null, processForm)
    : s2500;

  const preFlightErrors: string[] = [];

  if (eventType === "S2500" || eventType === "S2500_S2501") {
    const errs = await validateS2500FieldsStrict(
      enrichedS2500 as Parameters<typeof validateS2500FieldsStrict>[0],
      cnpjEmpregador,
      validationEmployees,
      processForm ?? undefined,
      ambiente,
    );
    if (errs.length > 0) preFlightErrors.push(formatStrictValidationError(errs, "S-2500"));
  }

  if (eventType === "S2501" || eventType === "S2500_S2501") {
    const errs = await validateS2501FieldsStrict(
      s2501 as Parameters<typeof validateS2501FieldsStrict>[0],
      cnpjEmpregador,
      validationEmployees,
      processForm ?? undefined,
      ambiente,
    );
    if (errs.length > 0) preFlightErrors.push(formatStrictValidationError(errs, "S-2501"));
  }

  if (preFlightErrors.length > 0) {
    res.status(422).json({ error: preFlightErrors.join("\n\n") });
    return;
  }

  const extraData = JSON.stringify({
    s2500: s2500 ?? null,
    s2501: s2501 ?? null,
    processForm: processForm ?? null,
    productionConfirmed: isProductionEnvironment(ambiente) && hasProductionConfirmation(productionConfirmed),
  });

  // Nome do usuário que está criando/finalizando a transmissão (via sessão)
  const finalizedBy: string | null = (req.session as unknown as Record<string, unknown>)?.name as string ?? null;

  const [tx] = await db
    .insert(transmissionsTable)
    .values({
      cnpjEmpregador,
      ambiente,
      status: "processing",
      eventType,
      employeeCount: employees.length > 0 ? employees.length : processForm ? 1 : 0,
      certificateId: certificateId ?? null,
      formId: formId ?? null,
      extraData,
      finalizedBy,
    })
    .returning();

  if (employees.length > 0) {
    await db
      .update(employeesTable)
      .set({ transmissionId: tx.id })
      .where(inArray(employeesTable.id, employeeIds));
  }

  if (processForm) {
    await db
      .update(processFormsTable)
      .set({ transmissionId: tx.id, updatedAt: new Date() })
      .where(eq(processFormsTable.id, processForm.id));
  }

  doTransmit(tx.id).catch(() => {});

  res.status(201).json(formatTransmission(tx));
});

// ─── Get transmission detail ───────────────────────────────────────────────
router.get("/transmissions/:id", async (req, res): Promise<void> => {
  const params = GetTransmissionParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [tx] = await db
    .select()
    .from(transmissionsTable)
    .where(eq(transmissionsTable.id, params.data.id));
  if (!tx) {
    res.status(404).json({ error: "Transmissão não encontrada" });
    return;
  }

  const employees = await db
    .select()
    .from(employeesTable)
    .where(eq(employeesTable.transmissionId, tx.id));

  res.json({
    ...formatTransmission(tx),
    employees: employees.map(formatEmployee),
    xmlS2500: tx.xmlS2500 ?? null,
    xmlS2501: tx.xmlS2501 ?? null,
    xmlAssinadoS2500: tx.xmlAssinadoS2500 ?? null,
    xmlAssinadoS2501: tx.xmlAssinadoS2501 ?? null,
    consultaResponse: tx.consultaResponse ?? null,
  });
});

// ─── Retification seed ─────────────────────────────────────────────────────
// Devolve os dados necessários para pré-preencher o formulário de retificação:
// extraData original (s2500/s2501) + nrRec extraído do consultaResponse.
router.get("/transmissions/:id/retification-seed", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }

  const [tx] = await db
    .select()
    .from(transmissionsTable)
    .where(eq(transmissionsTable.id, id));
  if (!tx) { res.status(404).json({ error: "Transmissão não encontrada" }); return; }

  let extraData: {
    s2500?: Record<string, unknown>;
    s2501?: Record<string, unknown>;
    processForm?: unknown;
    retificacaoDe?: number;
  } = {};
  try { if (tx.extraData) extraData = JSON.parse(tx.extraData); } catch { /* ignore */ }

  // Extrai todas as ocorrências de <nrRec> do consultaResponse
  const nrRecs: string[] = [];
  if (tx.consultaResponse) {
    for (const m of tx.consultaResponse.matchAll(/<nrRec>([^<]+)<\/nrRec>/g)) {
      const v = m[1].trim();
      if (v) nrRecs.push(v);
    }
  }

  let nrRecS2500: string | null = null;
  let nrRecS2501: string | null = null;

  if (tx.eventType === "S2500") {
    nrRecS2500 =
      nrRecs[0] ??
      (extraData.s2500?.nrRec as string | undefined) ??
      tx.protocoloEsocial ??
      null;
  } else if (tx.eventType === "S2501") {
    nrRecS2501 =
      nrRecs[0] ??
      (extraData.s2501?.nrRec as string | undefined) ??
      tx.protocoloEsocial ??
      null;
  } else if (tx.eventType === "S2500_S2501") {
    nrRecS2500 =
      nrRecs[0] ??
      (extraData.s2500?.nrRec as string | undefined) ??
      tx.protocoloEsocial ??
      null;
    nrRecS2501 =
      nrRecs[1] ??
      nrRecs[0] ??
      (extraData.s2501?.nrRec as string | undefined) ??
      tx.protocoloEsocial ??
      null;
  }

  res.json({
    id: tx.id,
    cnpjEmpregador: tx.cnpjEmpregador,
    ambiente: tx.ambiente,
    eventType: tx.eventType,
    formId: tx.formId ?? null,
    nrRecS2500,
    nrRecS2501,
    s2500: extraData.s2500 ?? null,
    s2501: extraData.s2501 ?? null,
  });
});

// ─── Download XML ──────────────────────────────────────────────────────────
router.get("/transmissions/:id/xml", async (req, res): Promise<void> => {
  const params = GetTransmissionXmlParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [tx] = await db
    .select()
    .from(transmissionsTable)
    .where(eq(transmissionsTable.id, params.data.id));
  if (!tx) {
    res.status(404).json({ error: "Transmissão não encontrada" });
    return;
  }

  res.json({
    transmissionId: tx.id,
    eventType: tx.eventType,
    xmlS2500: tx.xmlS2500 ?? null,
    xmlS2501: tx.xmlS2501 ?? null,
  });
});

// ─── Retry transmission ────────────────────────────────────────────────────
router.post("/transmissions/:id/retry", async (req, res): Promise<void> => {
  const params = RetryTransmissionParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [tx] = await db
    .select()
    .from(transmissionsTable)
    .where(eq(transmissionsTable.id, params.data.id));
  if (!tx) {
    res.status(404).json({ error: "Transmissão não encontrada" });
    return;
  }

  const productionConfirmed = (req.body as { productionConfirmed?: unknown } | undefined)?.productionConfirmed;
  const environmentError = assertTransmissionEnvironment(tx.ambiente, productionConfirmed);
  if (environmentError) {
    res.status(400).json({ error: environmentError });
    return;
  }
  if (isProductionEnvironment(tx.ambiente)) {
    const readinessError = await productionReadinessError();
    if (readinessError) {
      res.status(409).json({ error: readinessError });
      return;
    }
  }

  await db
    .update(transmissionsTable)
    .set({ status: "processing", errorMessage: null })
    .where(eq(transmissionsTable.id, tx.id));

  doTransmit(tx.id).catch(() => {});

  const [updated] = await db
    .select()
    .from(transmissionsTable)
    .where(eq(transmissionsTable.id, tx.id));
  res.json(formatTransmission(updated));
});

// ─── Retificar transmissão ────────────────────────────────────────────────
// Cria uma nova transmissão com indRetif=2 baseada nos dados da original.
// O frontend passa nrRecS2500 / nrRecS2501 (recibo do evento aceito pelo eSocial)
// e, opcionalmente, overrides nos campos s2500/s2501 para corrigir dados.
router.post("/transmissions/:id/retificar", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }

  const [original] = await db
    .select()
    .from(transmissionsTable)
    .where(eq(transmissionsTable.id, id));
  if (!original) { res.status(404).json({ error: "Transmissão não encontrada" }); return; }

  const body = req.body as {
    nrRecS2500?: string;
    nrRecS2501?: string;
    s2500Overrides?: Record<string, unknown>;
    s2501Overrides?: Record<string, unknown>;
    certificateId?: number;
    productionConfirmed?: boolean;
  };

  const environmentError = assertTransmissionEnvironment(original.ambiente, body.productionConfirmed);
  if (environmentError) {
    res.status(400).json({ error: environmentError });
    return;
  }
  if (isProductionEnvironment(original.ambiente)) {
    const readinessError = await productionReadinessError();
    if (readinessError) {
      res.status(409).json({ error: readinessError });
      return;
    }
  }

  // Carrega extraData original
  let extraData: {
    s2500?: Record<string, unknown>;
    s2501?: Record<string, unknown>;
    processForm?: typeof processFormsTable.$inferSelect;
    retificacaoDe?: number;
  } = {};
  try {
    if (original.extraData) extraData = JSON.parse(original.extraData);
  } catch { /* ignore */ }

  // Mescla dados originais com overrides + força indRetif=2 e nrRec
  const hasS2500 = original.eventType === "S2500" || original.eventType === "S2500_S2501";
  const hasS2501 = original.eventType === "S2501" || original.eventType === "S2500_S2501";

  const newS2500 = hasS2500
    ? { ...(extraData.s2500 ?? {}), ...(body.s2500Overrides ?? {}), indRetif: "2", nrRec: body.nrRecS2500 ?? "" }
    : null;

  const newS2501 = hasS2501
    ? { ...(extraData.s2501 ?? {}), ...(body.s2501Overrides ?? {}), indRetif: "2", nrRec: body.nrRecS2501 ?? "" }
    : null;

  const newExtraData = JSON.stringify({
    s2500: newS2500,
    s2501: newS2501,
    processForm: extraData.processForm ?? null,
    retificacaoDe: id,
    productionConfirmed: isProductionEnvironment(original.ambiente) && hasProductionConfirmation(body.productionConfirmed),
  });

  const retifFinalizedBy: string | null = (req.session as unknown as Record<string, unknown>)?.name as string ?? null;

  const [newTx] = await db
    .insert(transmissionsTable)
    .values({
      cnpjEmpregador: original.cnpjEmpregador,
      ambiente: original.ambiente,
      status: "processing",
      eventType: original.eventType,
      employeeCount: original.employeeCount,
      certificateId: body.certificateId ?? original.certificateId ?? null,
      formId: original.formId ?? null,
      extraData: newExtraData,
      finalizedBy: retifFinalizedBy,
    })
    .returning();

  // Copia funcionários vinculados à transmissão original
  const employees = await db
    .select()
    .from(employeesTable)
    .where(eq(employeesTable.transmissionId, id));

  if (employees.length > 0) {
    await db.insert(employeesTable).values(
      employees.map(({ id: _id, transmissionId: _tid, createdAt: _ca, ...rest }) => ({
        ...rest,
        transmissionId: newTx.id,
      })),
    );
  }

  doTransmit(newTx.id).catch(() => {});

  res.status(201).json(formatTransmission(newTx));
});

// ─── Consultar protocolo no eSocial ────────────────────────────────────────
router.post("/transmissions/:id/consultar", async (req, res): Promise<void> => {
  const params = ConsultarTransmissionParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [tx] = await db
    .select()
    .from(transmissionsTable)
    .where(eq(transmissionsTable.id, params.data.id));
  if (!tx) {
    res.status(404).json({ error: "Transmissão não encontrada" });
    return;
  }

  if (!tx.protocoloEsocial) {
    res.status(400).json({
      error: "Transmissão não possui protocolo eSocial para consultar. A transmissão precisa ter sido enviada com sucesso primeiro.",
    });
    return;
  }

  if (!tx.certificateId) {
    res.status(400).json({ error: "Transmissão sem certificado digital associado" });
    return;
  }
  const [cert] = await db
    .select()
    .from(certificatesTable)
    .where(eq(certificatesTable.id, tx.certificateId));
  if (!cert) {
    res.status(400).json({ error: "Certificado digital da transmissão não encontrado" });
    return;
  }

  try {
    const certInfo = loadCert(cert.pfxBase64, cert.password);
    const result = await consultarLoteEventos(
      tx.protocoloEsocial,
      tx.cnpjEmpregador,
      certInfo,
      tx.ambiente,
    );

    const now = new Date();
    await db
      .update(transmissionsTable)
      .set({
        consultaStatus: result.status,
        consultaResponse: result.response,
        consultaAt: now,
        ...(result.status === "processado" ? { status: "sent" } : {}),
      })
      .where(eq(transmissionsTable.id, tx.id));

    res.json({
      transmissionId: tx.id,
      consultaStatus: result.status,
      consultaAt: now.toISOString(),
      consultaResponse: result.response,
    });
  } catch (err) {
    const errMsg = String(err);
    await db
      .update(transmissionsTable)
      .set({
        consultaStatus: "erro",
        consultaResponse: errMsg,
        consultaAt: new Date(),
      })
      .where(eq(transmissionsTable.id, tx.id));

    res.status(500).json({
      error: `Erro ao consultar webservice eSocial: ${errMsg}`,
    });
  }
});

export default router;
