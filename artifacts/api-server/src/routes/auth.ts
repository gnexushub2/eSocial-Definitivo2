import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import type { Request } from "express";

declare module "express-session" {
  interface SessionData {
    userId: number;
    username: string;
    role: string;
    name: string;
    cliente: string | null;
  }
}

const router = Router();

function safeUser(u: typeof usersTable.$inferSelect) {
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    role: u.role,
    cliente: u.cliente ?? null,
    active: u.active,
    createdAt: u.createdAt.toISOString(),
  };
}

router.post("/auth/login", async (req: Request, res): Promise<void> => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (!username || !password) {
    res.status(400).json({ error: "Usuário e senha são obrigatórios" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.username, username));
  if (!user || !user.active) {
    res.status(401).json({ error: "Credenciais inválidas" });
    return;
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    res.status(401).json({ error: "Credenciais inválidas" });
    return;
  }

  req.session.userId = user.id;
  req.session.username = user.username;
  req.session.role = user.role;
  req.session.name = user.name;
  req.session.cliente = user.cliente ?? null;

  res.json(safeUser(user));
});

router.post("/auth/logout", (req: Request, res): void => {
  req.session.destroy(() => {});
  res.status(204).end();
});

// ── Gerar token de reset (admin only, called from users route) ────────────────
export async function generateResetToken(userId: number): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiry = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48h
  await db.update(usersTable)
    .set({ resetToken: token, resetTokenExpiry: expiry })
    .where(eq(usersTable.id, userId));
  return token;
}

// ── Verificar token (GET /auth/reset-password/:token) — público ───────────────
router.get("/auth/reset-password/:token", async (req: Request, res): Promise<void> => {
  const token = String(req.params.token);
  const [user] = await db.select().from(usersTable).where(eq(usersTable.resetToken, token));
  if (!user || !user.resetTokenExpiry || user.resetTokenExpiry < new Date()) {
    res.status(400).json({ error: "Link inválido ou expirado" });
    return;
  }
  res.json({ username: user.username, name: user.name });
});

// ── Redefinir senha (POST /auth/reset-password/:token) — público ──────────────
router.post("/auth/reset-password/:token", async (req: Request, res): Promise<void> => {
  const token = String(req.params.token);
  const { password } = req.body as { password?: string };
  if (!password || password.length < 6) {
    res.status(400).json({ error: "A senha deve ter pelo menos 6 caracteres" });
    return;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.resetToken, token));
  if (!user || !user.resetTokenExpiry || user.resetTokenExpiry < new Date()) {
    res.status(400).json({ error: "Link inválido ou expirado" });
    return;
  }
  const hashed = await bcrypt.hash(password, 10);
  await db.update(usersTable)
    .set({ password: hashed, resetToken: null, resetTokenExpiry: null })
    .where(eq(usersTable.id, user.id));
  res.json({ ok: true });
});

router.get("/auth/me", async (req: Request, res): Promise<void> => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Não autenticado" });
    return;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.session.userId));
  if (!user || !user.active) {
    req.session.destroy(() => {});
    res.status(401).json({ error: "Sessão inválida" });
    return;
  }
  res.json(safeUser(user));
});

export default router;
export { safeUser };
