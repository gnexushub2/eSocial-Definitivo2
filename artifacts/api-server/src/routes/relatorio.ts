import { Router } from "express";
import { db, processFormsTable, transmissionsTable } from "@workspace/db";
import { eq, and, gte, lte, like, SQL } from "drizzle-orm";

const router = Router();

function safeJson(s: string | null | undefined): Record<string, unknown> {
  if (!s) return {};
  try { return JSON.parse(s) as Record<string, unknown>; } catch { return {}; }
}

// GET /api/relatorio/opcoes — listas únicas para os dropdowns de filtro
router.get("/relatorio/opcoes", async (req, res): Promise<void> => {
  const rows = await db
    .select({
      cliente: processFormsTable.cliente,
      escritorio: processFormsTable.escritorioInformante,
    })
    .from(processFormsTable)
    .orderBy(processFormsTable.cliente);

  const clientes = [...new Set(rows.map(r => r.cliente).filter(Boolean))].sort() as string[];
  const escritorios = [...new Set(rows.map(r => r.escritorio).filter(Boolean))].sort() as string[];
  res.json({ clientes, escritorios });
});

router.get("/relatorio/dados", async (req, res): Promise<void> => {
  const {
    cliente = "",
    escritorio = "",
    dataInicio = "",
    dataFim = "",
    dataDecisaoInicio = "",
    dataDecisaoFim = "",
    eventType = "",
    status = "",
  } = req.query as Record<string, string>;

  const conditions: SQL[] = [];
  if (cliente)    conditions.push(like(processFormsTable.cliente, `%${cliente}%`));
  if (escritorio) conditions.push(like(processFormsTable.escritorioInformante, `%${escritorio}%`));
  // Filtro por data de criação do formulário
  if (dataInicio) conditions.push(gte(processFormsTable.createdAt, new Date(dataInicio)));
  if (dataFim) {
    const d = new Date(dataFim);
    d.setHours(23, 59, 59, 999);
    conditions.push(lte(processFormsTable.createdAt, d));
  }
  // Filtro por data da decisão (campo texto "YYYY-MM-DD")
  if (dataDecisaoInicio) conditions.push(gte(processFormsTable.dataDecisao, dataDecisaoInicio));
  if (dataDecisaoFim)    conditions.push(lte(processFormsTable.dataDecisao, dataDecisaoFim));

  const rows = await db
    .select()
    .from(processFormsTable)
    .leftJoin(transmissionsTable, eq(transmissionsTable.formId, processFormsTable.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(processFormsTable.createdAt);

  // In-memory post-filters (eventType, status)
  const filtered = rows.filter(r => {
    const tEvt = r.transmissions?.eventType ?? r.process_forms.categoriaEvento ?? "";
    const tSt  = r.transmissions?.status ?? "";
    if (eventType && !tEvt.includes(eventType)) return false;
    if (status    && tSt !== status)             return false;
    return true;
  });

  // ── Sheet 1: Resumo ──────────────────────────────────────────────────────
  const resumo = filtered.map(r => {
    const f = r.process_forms;
    const t = r.transmissions;
    const extra = safeJson(t?.extraData);
    const s2500 = extra.s2500 as Record<string, unknown> | undefined;
    const s2501 = extra.s2501 as Record<string, unknown> | undefined;
    const isEscriturado = !!(t && (t.status === "sent" || t.status === "xml_generated" || t.protocoloEsocial));
    // ISO datetime in Brasília-friendly format (UTC-3)
    const dtImportacao = (() => {
      const d = new Date(f.createdAt.getTime() - 3 * 60 * 60 * 1000);
      return d.toISOString().slice(0, 16).replace("T", " ");
    })();
    return {
      "ID Formulário": f.id,
      "ID Transmissão": t?.id ?? "",
      "Cliente": f.cliente ?? "",
      "Escritório": f.escritorioInformante ?? "",
      "Trabalhador (Formulário)": f.nomeReclamante,
      "CPF (Formulário)": f.cpfReclamante,
      "Trabalhador (Escrituração)": (s2500?.nmTrab ?? s2501?.nmTrab ?? f.nomeReclamante) as string,
      "CPF (Escrituração)": (s2500?.cpfTrab ?? s2501?.cpfTrab ?? f.cpfReclamante) as string,
      "Nº Processo": f.numeroProcesso ?? "",
      "Origem": f.origemProcesso ?? "",
      "Data Decisão": f.dataDecisao ?? "",
      "Tipo Evento": t?.eventType ?? f.categoriaEvento ?? "",
      "Competência Inicial": f.competenciaInicial ?? "",
      "Competência Final": f.competenciaFinal ?? "",
      "Escriturado": isEscriturado ? "Sim" : "Não",
      "Status Transmissão": t?.status ?? "Não transmitido",
      "Protocolo eSocial": t?.protocoloEsocial ?? "",
      "Consulta Status": t?.consultaStatus ?? "",
      "Ambiente": t?.ambiente ?? "",
      "CNPJ Empregador": t?.cnpjEmpregador ?? "",
      "Data/Hora Importação": dtImportacao,
      "Data Transmissão": t?.createdAt?.toISOString().slice(0, 10) ?? "",
      "Data Envio": t?.sentAt?.toISOString().slice(0, 10) ?? "",
    };
  });

  // ── Sheet 2: Formulário Detalhado ─────────────────────────────────────────
  const formularioDetalhado = filtered.map(r => {
    const f = r.process_forms;
    const t = r.transmissions;
    return {
      "ID": f.id,
      "ID Transmissão": t?.id ?? "",
      "Cliente": f.cliente ?? "",
      "Escritório": f.escritorioInformante ?? "",
      "Trabalhador": f.nomeReclamante,
      "CPF": f.cpfReclamante,
      "Data Nascimento": f.dataNascimento ?? "",
      "NIS/PIS": f.nisPis ?? "",
      "Nº Processo": f.numeroProcesso ?? "",
      "Origem": f.origemProcesso ?? "",
      "Reconhece Vínculo": f.reconhecimentoVinculo ?? "",
      "Tipo Contrato": f.tipoContrato ?? "",
      "Data Admissão": f.dataAdmissao ?? "",
      "Data Desligamento": f.dataDesligamento ?? "",
      "Motivo Desligamento": f.motivoDesligamento ?? "",
      "Aviso Prévio": f.avisoPrevio ?? "",
      "Comp. Inicial": f.competenciaInicial ?? "",
      "Comp. Final": f.competenciaFinal ?? "",
      "Contrib. Previdenciária": f.contribuicaoPrevidenciaria ?? "",
      "FGTS Devedor": f.fgtsDev ?? "",
      "Existe IRRF": f.existeIrrf ?? "",
      "Existe CP Segurado": f.existeContribSegurado ?? "",
      "Existe CP Patronal": f.existeContribPatronal ?? "",
      "Existe SAT/GILRAT": f.existeSatGilrat ?? "",
      "Existe Terceiros": f.existeTerceiros ?? "",
      "Resp. Subsidiária": f.responsabilidadeSubsidiaria ?? "",
      "Tipo Inscrição Responsável": f.tipoInscricaoResponsavel ?? "",
      "Nº Inscrição Responsável": f.numeroInscricaoResponsavel ?? "",
      "Categoria Evento": f.categoriaEvento ?? "",
      "Regime Trabalhista": f.regimeTrabalhista ?? "",
      "Regime Previdenciário": f.regimePrevidenciario ?? "",
      "UF Vara": f.uf ?? "",
      "Vara": f.vara ?? "",
      "Comarca": f.comarca ?? "",
      "Cód. Município IBGE": f.codMunicipio ?? "",
      "Data Sentença/Homol.": f.dataSentencaHomologacao ?? "",
      "Data Decisão": f.dataDecisao ?? "",
      "Trânsito Julgado": f.transitoJulgado ?? "",
      "Reintegração": f.reintegracao ?? "",
      "CNPJ Declarante": f.cnpjDeclarante ?? "",
      "Razão Social Declarante": f.razaoSocialDeclarante ?? "",
      "CNPJ Cliente": f.cnpjCliente ?? "",
      "Nome Cliente": f.nomeCliente ?? "",
      "Gatilho S-2500": f.gatilhoS2500 ?? "",
      "Gatilho S-2501": f.gatilhoS2501 ?? "",
      "Data Pagamento CP": f.dataPagamentoContribuicoes ?? "",
      "Data Criação": f.createdAt.toISOString().slice(0, 10),
    };
  });

  // ── Sheet 3: Competências — o que o cliente informou ──────────────────────
  const competencias: Record<string, unknown>[] = [];
  for (const r of filtered) {
    const f = r.process_forms;
    const t = r.transmissions;
    const compMap = safeJson(f.competenciaValores);
    for (const [mes, rawVals] of Object.entries(compMap)) {
      const v = (rawVals ?? {}) as Record<string, unknown>;
      competencias.push({
        "ID Formulário": f.id,
        "ID Transmissão": t?.id ?? "",
        "Cliente": f.cliente ?? "",
        "Escritório": f.escritorioInformante ?? "",
        "Trabalhador": f.nomeReclamante,
        "CPF": f.cpfReclamante,
        "Nº Processo": f.numeroProcesso ?? "",
        "Competência": mes,
        "BC CP Mensal": v.baseCP ?? v.vrBcCP ?? "",
        "BC CP 13º": v.baseCPDecimoTerceiro ?? v.vrBcCPDec ?? "",
        "Preencher FGTS": v.preencherFGTS ?? "",
        "BC FGTS": v.baseFGTS ?? v.vrBcFGTS ?? "",
        "BC FGTS SEFIP": v.baseFGTSSefip ?? "",
        "BC FGTS Anterior": v.baseFGTSAnterior ?? "",
      });
    }
  }

  // ── Sheet 4: Escrituração S-2500 — bases enviadas ────────────────────────
  const basesS2500: Record<string, unknown>[] = [];
  for (const r of filtered) {
    const f = r.process_forms;
    const t = r.transmissions;
    if (!t) continue;
    const extra = safeJson(t.extraData);
    const s2500 = extra.s2500 as Record<string, unknown> | undefined;
    const bcBases = (s2500?.bcBases ?? []) as Array<Record<string, unknown>>;
    for (const b of bcBases) {
      basesS2500.push({
        "ID Transmissão": t.id,
        "Status": t.status,
        "Protocolo": t.protocoloEsocial ?? "",
        "Cliente": f.cliente ?? "",
        "Escritório": f.escritorioInformante ?? "",
        "Trabalhador": (s2500?.nmTrab ?? f.nomeReclamante) as string,
        "CPF": (s2500?.cpfTrab ?? f.cpfReclamante) as string,
        "Nº Processo": f.numeroProcesso ?? "",
        "Competência": b.perRef ?? "",
        "BC CP Mensal": b.vrBcCP ?? "",
        "BC CP 13º": b.vrBcCPDec ?? "",
        "BC FGTS": b.vrBcFGTS ?? "",
        "Grau Exposição": b.grauExposicao ?? "",
      });
    }
  }

  // ── Sheet 5: Tributações S-2501 — calcTrib enviado ───────────────────────
  const tributacoes: Record<string, unknown>[] = [];
  for (const r of filtered) {
    const f = r.process_forms;
    const t = r.transmissions;
    if (!t) continue;
    const extra = safeJson(t.extraData);
    const s2501 = extra.s2501 as Record<string, unknown> | undefined;
    const tribs = (s2501?.tributacoes ?? []) as Array<Record<string, unknown>>;
    for (const trib of tribs) {
      tributacoes.push({
        "ID Transmissão": t.id,
        "Status": t.status,
        "Protocolo": t.protocoloEsocial ?? "",
        "Cliente": f.cliente ?? "",
        "Escritório": f.escritorioInformante ?? "",
        "Trabalhador": (s2501?.nmTrab ?? f.nomeReclamante) as string,
        "CPF": (s2501?.cpfTrab ?? f.cpfReclamante) as string,
        "Nº Processo": f.numeroProcesso ?? "",
        "Competência": trib.perRef ?? "",
        "Cód. Receita": trib.codReceita ?? "",
        "Valor CR": trib.valor ?? "",
        "BC CP Mensal": trib.vrBcCP ?? "",
        "BC CP 13º": trib.vrBcCPDec ?? "",
      });
    }
  }

  res.json({
    total: filtered.length,
    resumo,
    formularioDetalhado,
    competencias,
    basesS2500,
    tributacoes,
  });
});

export default router;
