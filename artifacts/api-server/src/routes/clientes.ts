import { Router } from "express";
import { db, employeesTable, clientesAdminTable } from "@workspace/db";
import { sql, eq } from "drizzle-orm";

const router = Router();

router.get("/clientes", async (_req, res): Promise<void> => {
  // Get all admin-registered clients
  const adminClientes = await db.select().from(clientesAdminTable).orderBy(clientesAdminTable.nome);

  // Get employee counts grouped by client name
  const empRows = await db
    .select({
      nome: employeesTable.cliente,
      totalColaboradores: sql<number>`count(*)::int`,
    })
    .from(employeesTable)
    .groupBy(employeesTable.cliente);

  const empMap = new Map(
    empRows.filter((r) => r.nome !== null).map((r) => [r.nome!.toLowerCase(), r.totalColaboradores])
  );

  // Build result: admin-registered clients with their employee counts
  const result = adminClientes.map((c) => ({
    id: c.id,
    nome: c.nome,
    cnpj: c.cnpj ?? null,
    totalColaboradores: empMap.get(c.nome.toLowerCase()) ?? 0,
  }));

  res.json(result);
});

export default router;
