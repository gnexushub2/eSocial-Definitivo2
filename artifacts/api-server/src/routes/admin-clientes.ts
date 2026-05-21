import { Router } from "express";
import { db, clientesAdminTable, escritoriosTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth, requireAdmin } from "../middleware/auth.js";

const router = Router();

// ── Clientes Admin ────────────────────────────────────────────

router.get("/admin/clientes", requireAuth, requireAdmin, async (_req, res): Promise<void> => {
  const rows = await db.select().from(clientesAdminTable).orderBy(clientesAdminTable.nome);
  res.json(rows);
});

router.post("/admin/clientes", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { nome, cnpj, email, telefone } = req.body as {
    nome?: string; cnpj?: string; email?: string; telefone?: string;
  };
  if (!nome) { res.status(400).json({ error: "nome é obrigatório" }); return; }

  const [created] = await db.insert(clientesAdminTable).values({ nome, cnpj, email, telefone }).returning();
  res.status(201).json(created);
});

router.patch("/admin/clientes/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }

  const { nome, cnpj, email, telefone } = req.body as {
    nome?: string; cnpj?: string; email?: string; telefone?: string;
  };
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (nome !== undefined) updates.nome = nome;
  if (cnpj !== undefined) updates.cnpj = cnpj;
  if (email !== undefined) updates.email = email;
  if (telefone !== undefined) updates.telefone = telefone;

  const [updated] = await db.update(clientesAdminTable).set(updates).where(eq(clientesAdminTable.id, id)).returning();
  if (!updated) { res.status(404).json({ error: "Cliente não encontrado" }); return; }
  res.json(updated);
});

router.delete("/admin/clientes/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }
  await db.delete(clientesAdminTable).where(eq(clientesAdminTable.id, id));
  res.status(204).end();
});

// ── Escritórios ───────────────────────────────────────────────

router.get("/admin/escritorios", requireAuth, async (req, res): Promise<void> => {
  const clienteId = req.query.clienteId ? Number(req.query.clienteId) : undefined;
  const rows = clienteId
    ? await db.select().from(escritoriosTable).where(eq(escritoriosTable.clienteId, clienteId)).orderBy(escritoriosTable.nome)
    : await db.select().from(escritoriosTable).orderBy(escritoriosTable.nome);
  res.json(rows);
});

router.post("/admin/escritorios", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { nome, clienteId, email, telefone } = req.body as {
    nome?: string; clienteId?: number; email?: string; telefone?: string;
  };
  if (!nome || !clienteId) { res.status(400).json({ error: "nome e clienteId são obrigatórios" }); return; }

  const [created] = await db.insert(escritoriosTable).values({ nome, clienteId, email, telefone }).returning();
  res.status(201).json(created);
});

router.patch("/admin/escritorios/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }

  const { nome, email, telefone } = req.body as { nome?: string; email?: string; telefone?: string; };
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (nome !== undefined) updates.nome = nome;
  if (email !== undefined) updates.email = email;
  if (telefone !== undefined) updates.telefone = telefone;

  const [updated] = await db.update(escritoriosTable).set(updates).where(eq(escritoriosTable.id, id)).returning();
  if (!updated) { res.status(404).json({ error: "Escritório não encontrado" }); return; }
  res.json(updated);
});

router.delete("/admin/escritorios/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }
  await db.delete(escritoriosTable).where(eq(escritoriosTable.id, id));
  res.status(204).end();
});

export default router;
