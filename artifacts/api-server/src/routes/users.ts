import { Router } from "express";
import bcrypt from "bcryptjs";
import { db, usersTable } from "@workspace/db";
import { eq, ne } from "drizzle-orm";
import { requireAuth, requireAdmin } from "../middleware/auth.js";
import { safeUser, generateResetToken } from "./auth.js";

const router = Router();

router.get("/users", requireAuth, requireAdmin, async (_req, res): Promise<void> => {
  const users = await db.select().from(usersTable).orderBy(usersTable.createdAt);
  res.json(users.map(safeUser));
});

router.post("/users", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { username, password, name, role, cliente, active } = req.body as {
    username?: string; password?: string; name?: string;
    role?: string; cliente?: string; active?: boolean;
  };

  if (!username || !password || !name || !role) {
    res.status(400).json({ error: "username, password, name e role são obrigatórios" });
    return;
  }
  if (!["admin", "empresa", "colaborador", "escritorio"].includes(role)) {
    res.status(400).json({ error: "role inválido. Use: admin, empresa, colaborador, escritorio" });
    return;
  }

  const hashed = await bcrypt.hash(password, 10);
  const [user] = await db.insert(usersTable).values({
    username,
    password: hashed,
    name,
    role,
    cliente: cliente ?? null,
    active: active ?? true,
  }).returning();

  res.status(201).json(safeUser(user));
});

router.patch("/users/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }

  const { password, name, role, cliente, active, username } = req.body as {
    password?: string; name?: string; role?: string;
    cliente?: string; active?: boolean; username?: string;
  };

  const updates: Record<string, unknown> = {};
  if (username !== undefined) updates.username = username;
  if (name !== undefined) updates.name = name;
  if (role !== undefined) updates.role = role;
  if (cliente !== undefined) updates.cliente = cliente;
  if (active !== undefined) updates.active = active;
  if (password) updates.password = await bcrypt.hash(password, 10);

  const [updated] = await db.update(usersTable).set(updates).where(eq(usersTable.id, id)).returning();
  if (!updated) { res.status(404).json({ error: "Usuário não encontrado" }); return; }
  res.json(safeUser(updated));
});

router.delete("/users/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }
  await db.delete(usersTable).where(eq(usersTable.id, id));
  res.status(204).end();
});

// POST /api/users/:id/reset-link — gera um link de alteração de senha (admin only)
router.post("/users/:id/reset-link", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID inválido" }); return; }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id));
  if (!user) { res.status(404).json({ error: "Usuário não encontrado" }); return; }
  const token = await generateResetToken(id);
  res.json({ token });
});

export default router;
