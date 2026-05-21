import { Router } from "express";
import { db, transmissionsTable, employeesTable, certificatesTable } from "@workspace/db";
import { sql } from "drizzle-orm";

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
    createdAt: t.createdAt.toISOString(),
    sentAt: t.sentAt ? t.sentAt.toISOString() : null,
  };
}

router.get("/dashboard/summary", async (_req, res): Promise<void> => {
  const [txStats] = await db
    .select({
      total: sql<number>`count(*)::int`,
      sent: sql<number>`count(*) filter (where status = 'sent')::int`,
      error: sql<number>`count(*) filter (where status = 'error')::int`,
      pending: sql<number>`count(*) filter (where status = 'pending' or status = 'processing')::int`,
    })
    .from(transmissionsTable);

  const [empStats] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(employeesTable);

  const [certStats] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(certificatesTable);

  res.json({
    totalTransmissions: txStats.total,
    totalEmployees: empStats.total,
    sentCount: txStats.sent,
    errorCount: txStats.error,
    pendingCount: txStats.pending,
    activeCertificates: certStats.total,
  });
});

router.get("/dashboard/recent", async (_req, res): Promise<void> => {
  const recent = await db
    .select()
    .from(transmissionsTable)
    .orderBy(sql`${transmissionsTable.createdAt} desc`)
    .limit(10);
  res.json(recent.map(formatTransmission));
});

export default router;
