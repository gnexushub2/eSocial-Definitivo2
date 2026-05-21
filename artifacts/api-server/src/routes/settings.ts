import { Router } from "express";
import fs from "fs";
import path from "path";

const router = Router();

const DATA_DIR = path.resolve(process.cwd(), "data");
const LOGO_PATH = path.join(DATA_DIR, "logo.json");
const CONTACT_PATH = path.join(DATA_DIR, "contact.json");

const DEFAULT_CONTACT = { email: "gnexusolution@outlook.com", whatsapp: "5511977293938" };

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function requireAdmin(req: any, res: any, next: any) {
  const user = req.session?.user;
  if (!user || user.role !== "admin") {
    res.status(403).json({ error: "Acesso restrito a administradores" });
    return;
  }
  next();
}

router.get("/settings/logo", (_req, res): void => {
  try {
    if (!fs.existsSync(LOGO_PATH)) {
      res.status(404).json({ logo: null });
      return;
    }
    const raw = fs.readFileSync(LOGO_PATH, "utf-8");
    const data = JSON.parse(raw) as { logo: string };
    res.json(data);
  } catch {
    res.status(500).json({ error: "Erro ao ler logo" });
  }
});

router.post("/settings/logo", requireAdmin, (req, res): void => {
  const { logo } = req.body as { logo?: string };
  if (!logo || !logo.startsWith("data:image/")) {
    res.status(400).json({ error: "Logo inválido. Envie uma imagem em base64 (data:image/...)" });
    return;
  }
  try {
    ensureDataDir();
    fs.writeFileSync(LOGO_PATH, JSON.stringify({ logo }), "utf-8");
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Erro ao salvar logo" });
  }
});

router.delete("/settings/logo", requireAdmin, (_req, res): void => {
  try {
    if (fs.existsSync(LOGO_PATH)) fs.unlinkSync(LOGO_PATH);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Erro ao remover logo" });
  }
});

// ── Contact settings (public read, admin write) ────────────────────────────

router.get("/settings/contact", (_req, res): void => {
  try {
    if (!fs.existsSync(CONTACT_PATH)) { res.json(DEFAULT_CONTACT); return; }
    const raw = fs.readFileSync(CONTACT_PATH, "utf-8");
    res.json({ ...DEFAULT_CONTACT, ...JSON.parse(raw) });
  } catch {
    res.json(DEFAULT_CONTACT);
  }
});

router.post("/settings/contact", requireAdmin, (req, res): void => {
  const { email, whatsapp } = req.body as { email?: string; whatsapp?: string };
  if (!email && !whatsapp) {
    res.status(400).json({ error: "Informe ao menos email ou whatsapp" });
    return;
  }
  try {
    ensureDataDir();
    const current = fs.existsSync(CONTACT_PATH)
      ? JSON.parse(fs.readFileSync(CONTACT_PATH, "utf-8"))
      : { ...DEFAULT_CONTACT };
    const updated = { ...current, ...(email ? { email } : {}), ...(whatsapp ? { whatsapp } : {}) };
    fs.writeFileSync(CONTACT_PATH, JSON.stringify(updated), "utf-8");
    res.json({ ok: true, ...updated });
  } catch {
    res.status(500).json({ error: "Erro ao salvar contato" });
  }
});

export default router;
