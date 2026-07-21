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
import { loadCert, signLoteXml, enviarLoteEventos, consultarLoteEventos } from "../lib/esocial-send.js";
import type { Employee } from "@workspace/db";

const router = Router();

function formatTransmission(t: typeof transmissionsTable.$inferSelect) {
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
  };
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
    matricula: "000000",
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

  try {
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
        xmlAssinadoS2500 = signLoteXml(xmlS2500, certInfo);
        const envioResult = await enviarLoteEventos(xmlAssinadoS2500, certInfo, tx.ambiente);
        protocoloS2500 = envioResult.protocolo;
      }

      if (xmlS2501) {
        xmlAssinadoS2501 = signLoteXml(xmlS2501, certInfo);
        const envioResult = await enviarLoteEventos(xmlAssinadoS2501, certInfo, tx.ambiente);
        protocoloS2501 = envioResult.protocolo;
      }
    }

    // Use S-2500 protocol as the primary protocol (or S-2501 if only S-2501)
    const protocolo = protocoloS2500 ?? protocoloS2501;
    // Status: sent when signed+transmitted, xml_generated when only XML was produced
    const finalStatus = certRow ? "sent" : "xml_generated";

    await db
      .update(transmissionsTable)
      .set({
        status: finalStatus,
        xmlS2500,
        xmlS2501,
        xmlAssinadoS2500,
        xmlAssinadoS2501,
        protocoloEsocial: protocolo,
        sentAt: certRow ? new Date() : null,
      })
      .where(eq(transmissionsTable.id, transmissionId));
  } catch (err) {
    await db
      .update(transmissionsTable)
      .set({
        status: "error",
        errorMessage: String(err),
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
    eventType?: string;
    employeeIds?: number[];
    certificateId?: number;
    formId?: number;
    s2500?: Record<string, unknown>;
    s2501?: Record<string, unknown>;
  };

  const { cnpjEmpregador, ambiente, eventType, certificateId, formId, s2500, s2501 } = body;
  const employeeIds = body.employeeIds ?? [];

  if (!cnpjEmpregador || !ambiente || !eventType) {
    res.status(400).json({
      error: "Campos obrigatórios: cnpjEmpregador, ambiente, eventType",
    });
    return;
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

  const extraData = JSON.stringify({
    s2500: s2500 ?? null,
    s2501: s2501 ?? null,
    processForm: processForm ?? null,
  });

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
