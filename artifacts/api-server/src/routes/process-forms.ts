import { Router } from "express";
import { db, processFormsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

function formatForm(f: typeof processFormsTable.$inferSelect) {
  return {
    ...f,
    transmissionId: f.transmissionId ?? null,
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
  };
}

router.get("/process-forms", async (req, res): Promise<void> => {
  const cliente = typeof req.query.cliente === "string" ? req.query.cliente : undefined;
  const escritorio = typeof req.query.escritorio === "string" ? req.query.escritorio : undefined;
  const cpf = typeof req.query.cpf === "string" ? req.query.cpf : undefined;

  const forms = await db.select().from(processFormsTable).orderBy(processFormsTable.createdAt);

  const filtered = forms.filter((f) => {
    if (cliente && f.cliente !== cliente) return false;
    if (escritorio && f.escritorioInformante !== escritorio) return false;
    if (cpf) {
      const normalizedCpf = cpf.replace(/\D/g, "");
      const formCpf = (f.cpfReclamante ?? "").replace(/\D/g, "");
      if (!formCpf.includes(normalizedCpf)) return false;
    }
    return true;
  });

  res.json(filtered.map(formatForm));
});

router.post("/process-forms", async (req, res): Promise<void> => {
  const b = req.body as Record<string, string>;

  const nomeReclamante = b.nomeTrabalhador ?? b.nomeReclamante ?? "";
  const cpfReclamante  = b.cpfTrabalhador  ?? b.cpfReclamante  ?? "";

  const [form] = await db.insert(processFormsTable).values({
    // Etapa 0
    cliente:               b.cliente               ?? null,
    escritorioInformante:  b.escritorioInformante  ?? null,

    // Etapa 1
    origemProcesso:              b.origemProcesso              ?? null,
    numeroProcesso:              b.numeroProcesso              ?? null,
    temObservacoes:              b.temObservacoes              ?? null,
    observacoes:                 b.observacoes                 ?? null,
    dataDecisao:                 b.dataDecisao                 ?? null,
    transitoJulgado:             b.transitoJulgado             ?? null,
    responsabilidadeSubsidiaria: b.responsabilidadeSubsidiaria ?? null,
    tipoInscricaoResponsavel:    b.tipoInscricaoResponsavel    ?? null,
    numeroInscricaoResponsavel:  b.numeroInscricaoResponsavel  ?? null,

    // Etapa 2
    nomeReclamante,
    cpfReclamante,
    dataNascimento: b.dataNascimento ?? null,
    possuiNisPis:   b.possuiNisPis   ?? null,
    nisPis:         b.nisPis         ?? null,

    // Etapa 3
    reconhecimentoVinculo:   b.reconhecimentoVinculo   ?? null,
    matriculaExiste:         b.matriculaExiste         ?? null,
    matricula:               b.matricula               ?? null,
    categoriaEmpregado:      b.categoriaEmpregado      ?? null,
    tipoContrato:            b.tipoContrato            ?? null,
    dataAdmissao:            b.dataAdmissao            ?? null,
    dataDesligamento:        b.dataDesligamento        ?? null,
    motivoDesligamento:      b.motivoDesligamento      ?? null,
    avisoPrevio:             b.avisoPrevio             ?? null,
    fgtsDev:                 b.fgtsDev                 ?? null,
    contribuicaoPrevidenciaria: b.contribuicaoPrevidenciaria ?? null,

    // Etapa 4
    competenciaInicial: b.competenciaInicial ?? null,
    competenciaFinal:   b.competenciaFinal   ?? null,

    // Etapa 5 — Tributos
    existeIrrf:            b.existeIrrf            ?? null,
    existeContribSegurado: b.existeContribSegurado ?? null,
    existeContribPatronal: b.existeContribPatronal ?? null,
    existeSatGilrat:       b.existeSatGilrat       ?? null,
    existeTerceiros:       b.existeTerceiros       ?? null,

    // Etapa 6 — Sucessão
    existeSucessao:                b.existeSucessao                ?? null,
    existeGrupoEconomico:          b.existeGrupoEconomico          ?? null,
    existeResponsabilidadeSolidaria: b.existeResponsabilidadeSolidaria ?? null,

    // Etapa 7 — Múltiplos
    multiplosTrabalhadores: b.multiplosTrabalhadores ?? null,
    multiplosPeriodos:      b.multiplosPeriodos      ?? null,
    multiplasCompetencias:  b.multiplasCompetencias  ?? null,

    // Etapa 8 — Finalização
    eventoSeraEnviado:    b.eventoSeraEnviado    ?? null,
    tipoEvento:           b.tipoEvento           ?? null,
    numeroReciboAnterior: b.numeroReciboAnterior ?? null,

    // Categoria do evento e novos campos
    categoriaEvento:  b.categoriaEvento  ?? null,
    vrDecimoTerceiro: b.vrDecimoTerceiro ?? null,
    irTipo:           b.irTipo           ?? null,
    irBase:           b.irBase           ?? null,
    irImpDevido:      b.irImpDevido      ?? null,

    // Identificação do estabelecimento pagador
    tipoInscricaoEstabelecimento:   b.tipoInscricaoEstabelecimento   ?? null,
    numeroInscricaoEstabelecimento: b.numeroInscricaoEstabelecimento ?? null,

    // Valores por competência (JSON)
    competenciaValores: b.competenciaValores ?? null,

    // Campos legados
    tipoAcao:                   b.tipoAcao                   ?? null,
    linkIntegra:                b.linkIntegra                ?? null,
    razaoSocialDeclarante:      b.razaoSocialDeclarante      ?? null,
    cnpjDeclarante:             b.cnpjDeclarante             ?? null,
    tipoInscricaoDeclarante:    b.tipoInscricaoDeclarante    ?? null,
    unidadeNegocioDeclarante:   b.unidadeNegocioDeclarante   ?? null,
    tipoProcesso:               b.tipoProcesso               ?? null,
    razaoSocialReclamada:       b.razaoSocialReclamada       ?? null,
    tipoInscricaoReclamada:     b.tipoInscricaoReclamada     ?? null,
    cnpjReclamada:              b.cnpjReclamada              ?? null,
    dataDistribuicao:           b.dataDistribuicao           ?? null,
    faseAtual:                  b.faseAtual                  ?? null,
    comarca:                    b.comarca                    ?? null,
    uf:                         b.uf                         ?? null,
    vara:                       b.vara                       ?? null,
    codMunicipio:               b.codMunicipio               ?? null,
    razaoSocialSindicato:       b.razaoSocialSindicato       ?? null,
    cnpjSindicato:              b.cnpjSindicato              ?? null,
    razaoSocialCliente:         b.razaoSocialCliente         ?? null,
    tipoInscricaoCliente:       b.tipoInscricaoCliente       ?? null,
    cnpjCliente:                b.cnpjCliente                ?? null,
    unidadeNegocioCliente:      b.unidadeNegocioCliente      ?? null,
    nomeCliente:                b.nomeCliente                ?? null,
    dataConciliacao:            b.dataConciliacao            ?? null,
    ambitoConciliacao:          b.ambitoConciliacao          ?? null,
    gatilhoS2500:               b.gatilhoS2500               ?? null,
    gatilhoS2500Secundario:     b.gatilhoS2500Secundario     ?? null,
    obrigacaoDeferida:          b.obrigacaoDeferida          ?? null,
    prazoDeferido:              b.prazoDeferido              ?? null,
    gatilhoS2501:               b.gatilhoS2501               ?? null,
    estrategiaCalculos:         b.estrategiaCalculos         ?? null,
    estrategiaQuitacao:         b.estrategiaQuitacao         ?? null,
    fluxoNormalEsocial:         b.fluxoNormalEsocial         ?? null,
    dataPagamentoContribuicoes: b.dataPagamentoContribuicoes ?? null,
    dataSentencaHomologacao:    b.dataSentencaHomologacao    ?? null,
    regimeTrabalhista:          b.regimeTrabalhista          ?? null,
    regimePrevidenciario:       b.regimePrevidenciario       ?? null,
    tempoParcial:               b.tempoParcial               ?? null,
    statusContrato:             b.statusContrato             ?? null,
    dataAvisoPrevio:            b.dataAvisoPrevio            ?? null,
    reintegracao:               b.reintegracao               ?? null,
    dataReintegracao:           b.dataReintegracao           ?? null,
    unicidadeContratual:        b.unicidadeContratual        ?? null,
    dataUnicidadeContratual:    b.dataUnicidadeContratual    ?? null,
    sucessaoEmpresarial:        b.sucessaoEmpresarial        ?? null,
    dataSucessaoEmpresarial:    b.dataSucessaoEmpresarial    ?? null,
    reconhecimentoCategoria:    b.reconhecimentoCategoria    ?? null,
    novoCbo:                    b.novoCbo                    ?? null,
    repercussaoProcesso:        b.repercussaoProcesso        ?? null,
    remuneracaoBase:            b.remuneracaoBase            ?? null,
    baseDecimoTerceiro:         b.baseDecimoTerceiro         ?? null,
  }).returning();

  res.status(201).json(formatForm(form));
});

router.get("/process-forms/:id", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }
  const [form] = await db.select().from(processFormsTable).where(eq(processFormsTable.id, id));
  if (!form) { res.status(404).json({ error: "Formulário não encontrado" }); return; }
  res.json(formatForm(form));
});

router.patch("/process-forms/:id", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }
  const body = req.body as Record<string, string>;
  const [updated] = await db.update(processFormsTable)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(processFormsTable.id, id))
    .returning();
  if (!updated) { res.status(404).json({ error: "Formulário não encontrado" }); return; }
  res.json(formatForm(updated));
});

router.delete("/process-forms/:id", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }
  await db.delete(processFormsTable).where(eq(processFormsTable.id, id));
  res.status(204).end();
});

router.post("/process-forms/import", async (req, res): Promise<void> => {
  const { rows, cliente: clienteGlobal } = req.body as {
    rows: Record<string, string>[];
    cliente?: string;
  };
  if (!Array.isArray(rows) || rows.length === 0) {
    res.status(400).json({ error: "Nenhuma linha fornecida" });
    return;
  }

  let imported = 0;
  const errors: string[] = [];

  const hasCompetenciaCol = rows.some((r) => !!r.competencia);

  if (hasCompetenciaCol) {
    // ── Novo formato: uma linha por competência por trabalhador ───────────
    // Agrupa por cpf_trabalhador + numero_processo
    const grupos = new Map<string, Record<string, string>[]>();
    for (const row of rows) {
      const cpf = (row.cpf_trabalhador ?? row.cpf ?? "").trim();
      const proc = (row.numero_processo ?? "").trim();
      const key = `${cpf}||${proc}`;
      if (!grupos.has(key)) grupos.set(key, []);
      grupos.get(key)!.push(row);
    }

    for (const [, grupoRows] of grupos) {
      const first = grupoRows[0];
      const nome = (first.nome_trabalhador ?? first.nome ?? "").trim();
      const cpf  = (first.cpf_trabalhador  ?? first.cpf  ?? "").trim();

      if (!nome || !cpf) {
        errors.push(`Grupo ignorado — nome ou CPF ausente`);
        continue;
      }

      // Monta competenciaValores JSON
      const competenciaValores: Record<string, {
        baseCP: string; baseCPDecimoTerceiro: string;
        preencherFGTS: boolean; baseFGTS: string;
        baseFGTSSefip: string; baseFGTSAnterior: string;
        preencherFGTSDec?: boolean; baseFGTSDec?: string;
        baseFGTSDecSefip?: string; baseFGTSDecAnterior?: string;
      }> = {};

      let competenciaInicial = first.competencia_inicial ?? "";
      let competenciaFinal   = first.competencia_final   ?? "";

      for (const row of grupoRows) {
        const comp = (row.competencia ?? "").trim();
        if (!comp) continue;
        // Normaliza chave para AAAA-MM
        const parts = comp.split("/");
        const key = parts.length === 2 ? `${parts[1]}-${parts[0].padStart(2, "0")}` : comp;

        competenciaValores[key] = {
          baseCP: row.base_cp_remuneracao ?? "0,00",
          baseCPDecimoTerceiro: row.base_cp_decimo_terceiro ?? "0,00",
          preencherFGTS: (row.preencher_fgts ?? "").toLowerCase() === "sim",
          baseFGTS: row.base_fgts ?? "0,00",
          baseFGTSSefip: row.base_fgts_sefip ?? "0,00",
          baseFGTSAnterior: row.base_fgts_anterior ?? "0,00",
          preencherFGTSDec: (row.preencher_fgts_dec ?? "").toLowerCase() === "sim",
          baseFGTSDec: row.base_fgts_dec ?? "0,00",
          baseFGTSDecSefip: row.base_fgts_dec_sefip ?? "0,00",
          baseFGTSDecAnterior: row.base_fgts_dec_anterior ?? "0,00",
        };

        // Atualiza competência inicial/final automaticamente
        if (!competenciaInicial || comp < competenciaInicial) competenciaInicial = comp;
        if (!competenciaFinal   || comp > competenciaFinal)   competenciaFinal   = comp;
      }

      try {
        await db.insert(processFormsTable).values({
          nomeReclamante:     nome,
          cpfReclamante:      cpf,
          dataNascimento:     first.data_nascimento     ?? null,
          numeroProcesso:     first.numero_processo     ?? null,
          origemProcesso:     first.origem_processo     ?? null,
          dataAdmissao:       first.data_admissao       ?? null,
          dataDesligamento:   first.data_desligamento   ?? null,
          motivoDesligamento: first.motivo_desligamento ?? null,
          tipoContrato:       first.tipo_contrato       ?? null,
          avisoPrevio:        first.aviso_previo        ?? null,
          competenciaInicial: competenciaInicial || null,
          competenciaFinal:   competenciaFinal   || null,
          irTipo:             first.tipo_ir             ?? null,
          irBase:             first.base_ir             ?? null,
          irImpDevido:        first.imp_devido_ir       ?? null,
          categoriaEvento:    first.tipo_evento         ?? null,
          cliente:            first.cliente ?? clienteGlobal ?? null,
          escritorioInformante: first.escritorio        ?? null,
          // Novos campos Contrato
          tipoInscricaoEstabelecimento:   first.tipo_inscricao_estabelecimento   ?? null,
          numeroInscricaoEstabelecimento: first.numero_inscricao_estabelecimento ?? null,
          repercussaoProcesso:            first.repercussao_processo             ?? null,
          competenciaValores: Object.keys(competenciaValores).length > 0
            ? JSON.stringify(competenciaValores)
            : null,
        });
        imported++;
      } catch (e) {
        errors.push(`Erro ao inserir "${nome}": ${String(e)}`);
      }
    }
  } else {
    // ── Formato padrão: uma linha por trabalhador (inclui exportação MS Forms normalizada) ──
    for (const row of rows) {
      const nome = (row.nome_trabalhador ?? row.nome ?? "").trim();
      const cpf  = (row.cpf_trabalhador  ?? row.cpf  ?? "").trim();

      if (!nome || !cpf) {
        errors.push(`Linha ignorada — nome ou CPF ausente: ${JSON.stringify(row)}`);
        continue;
      }

      // Categoria do evento: campo explícito ou derivado dos gatilhos
      let categoriaEvento = row.tipo_evento || null;
      if (!categoriaEvento) {
        if (row.gatilho_s2500) categoriaEvento = "S-2500";
        else if (row.gatilho_s2501) categoriaEvento = "S-2501";
      }

      const v = (field: string) => row[field]?.trim() || null;

      try {
        await db.insert(processFormsTable).values({
          // Trabalhador
          nomeReclamante:     nome,
          cpfReclamante:      cpf,
          dataNascimento:     v("data_nascimento"),

          // Processo
          numeroProcesso:     v("numero_processo"),
          origemProcesso:     v("origem_processo"),
          observacoes:        v("observacoes"),
          linkIntegra:        v("link_integra"),

          // Vínculo empregatício
          dataAdmissao:       v("data_admissao"),
          dataDesligamento:   v("data_desligamento"),
          motivoDesligamento: v("motivo_desligamento"),
          tipoContrato:       v("tipo_contrato"),
          avisoPrevio:        v("aviso_previo"),
          statusContrato:     v("status_contrato"),
          dataAvisoPrevio:    v("data_aviso_previo"),
          regimeTrabalhista:  v("regime_trabalhista"),
          regimePrevidenciario: v("regime_previdenciario"),
          tempoParcial:       v("tempo_parcial"),

          // Período
          competenciaInicial: v("competencia_inicial"),
          competenciaFinal:   v("competencia_final"),

          // Evento
          categoriaEvento,

          // Escritório / cliente
          cliente:              v("cliente") ?? clienteGlobal ?? null,
          escritorioInformante: v("escritorio"),

          // Declarante (empresa que faz a escrituração)
          tipoAcao:                v("tipo_acao"),
          razaoSocialDeclarante:   v("razao_social_declarante"),
          cnpjDeclarante:          v("cnpj_declarante"),
          tipoInscricaoDeclarante: v("tipo_inscricao_declarante"),
          unidadeNegocioDeclarante: v("unidade_negocio_declarante"),

          // Processo judicial
          tipoProcesso:         v("tipo_processo"),
          dataDistribuicao:     v("data_distribuicao"),
          faseAtual:            v("fase_atual"),
          comarca:              v("comarca"),
          uf:                   v("uf"),
          vara:                 v("vara"),

          // Reclamada principal
          razaoSocialReclamada:    v("razao_social_reclamada"),
          tipoInscricaoReclamada:  v("tipo_inscricao_reclamada"),
          cnpjReclamada:           v("cnpj_reclamada"),

          // Sindicato
          razaoSocialSindicato: v("razao_social_sindicato"),
          cnpjSindicato:        v("cnpj_sindicato"),

          // Cliente (estabelecimento pagador)
          razaoSocialCliente:    v("razao_social_cliente"),
          tipoInscricaoCliente:  v("tipo_inscricao_cliente"),
          cnpjCliente:           v("cnpj_cliente"),
          unidadeNegocioCliente: v("unidade_negocio_cliente"),

          // CCP / NINTER
          dataConciliacao:   v("data_conciliacao"),
          ambitoConciliacao: v("ambito_conciliacao"),

          // Gatilhos e estratégias
          gatilhoS2500:           v("gatilho_s2500"),
          gatilhoS2500Secundario: v("gatilho_s2500_secundario"),
          obrigacaoDeferida:      v("obrigacao_deferida"),
          prazoDeferido:          v("prazo_deferido"),
          gatilhoS2501:           v("gatilho_s2501"),
          estrategiaCalculos:     v("estrategia_calculos"),
          estrategiaQuitacao:     v("estrategia_quitacao"),
          fluxoNormalEsocial:     v("fluxo_normal_esocial"),
          dataPagamentoContribuicoes: v("data_pagamento_contribuicoes"),
          dataSentencaHomologacao:    v("data_sentenca_homologacao"),

          // Situações especiais deferidas
          reintegracao:           v("reintegracao"),
          dataReintegracao:       v("data_reintegracao"),
          unicidadeContratual:    v("unicidade_contratual"),
          dataUnicidadeContratual: v("data_unicidade_contratual"),
          sucessaoEmpresarial:    v("sucessao_empresarial"),
          dataSucessaoEmpresarial: v("data_sucessao_empresarial"),
          reconhecimentoCategoria: v("reconhecimento_categoria"),
          novoCbo:                v("novo_cbo"),

          // Repercussão
          repercussaoProcesso: v("repercussao_processo"),

          // Tributos (preenchidos na transmissão, mas aceitos se presentes)
          irTipo:      v("tipo_ir"),
          irBase:      v("base_ir"),
          irImpDevido: v("imp_devido_ir"),
          baseDecimoTerceiro: v("base_decimo_terceiro"),
          vrDecimoTerceiro:   v("vr_decimo_terceiro"),

          // Estabelecimento pagador
          tipoInscricaoEstabelecimento:   v("tipo_inscricao_estabelecimento"),
          numeroInscricaoEstabelecimento: v("numero_inscricao_estabelecimento"),
        });
        imported++;
      } catch (e) {
        errors.push(`Erro ao inserir "${nome}": ${String(e)}`);
      }
    }
  }

  res.json({ imported, errors });
});

export default router;
