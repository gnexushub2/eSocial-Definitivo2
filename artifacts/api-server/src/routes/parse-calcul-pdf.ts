import { Router } from "express";
import multer from "multer";
import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs/promises";
import os from "os";
import path from "path";

const execFileP = promisify(execFile);

const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "application/pdf" || file.originalname.toLowerCase().endsWith(".pdf")) {
      cb(null, true);
    } else {
      cb(new Error("Apenas arquivos PDF são aceitos"));
    }
  },
});

const router = Router();

// ─── helpers ───────────────────────────────────────────────────────────────

/** Parse Brazilian number "1.234,56" or "1234.56" → number */
function parseBr(s: string): number {
  const str = s.trim().replace(/\./g, "").replace(",", ".");
  return parseFloat(str) || 0;
}

function fmtBr(n: number): string {
  return n.toFixed(2);
}

/**
 * Extract the first Brazilian-format amount (exactly 2 decimal digits)
 * found in the slice of `line` starting at character `col`,
 * searching up to `windowSize` characters.
 */
function extractNumericAt(line: string, col: number, windowSize = 28): number {
  const start = Math.max(0, col - 2);
  const segment = line.slice(start, Math.min(line.length, start + windowSize));
  // Match BR-format amount with exactly 2 decimal digits (not percentage rates like "8,00 %" which have 2 decimals too...)
  // We need to distinguish amounts from percentage rates — percentages are followed by ' %' or '%'
  // Strategy: find all candidates, filter out those immediately followed by spaces then %
  const segAfter = line.slice(start);
  const amountRe = /\d{1,3}(?:\.\d{3})*,\d{2}(?!\d)/g;
  let match: RegExpExecArray | null;
  while ((match = amountRe.exec(segment)) !== null) {
    // Check what follows this number in the full line
    const absPos = start + match.index + match[0].length;
    const after = line.slice(absPos, absPos + 4).trimStart();
    if (after.startsWith("%")) continue; // skip percentage rates
    return parseBr(match[0]);
  }
  return 0;
}

// ─── S-2500 / S-2501 types ─────────────────────────────────────────────────

interface S2500Row {
  perRef: string;   // AAAA-MM
  baseCP: string;   // "2065.36"
  baseCPDec: string;
  baseFGTS: string;
}

interface S2501Row {
  perRef: string;
  devidoSegurado: string;  // código 108251
  devidoEmpresa: string;   // código 113851
  devidoSAT: string;       // código 164651
}

// ─── parser ────────────────────────────────────────────────────────────────

function parseLayoutText(text: string): { s2500: S2500Row[]; s2501: S2501Row[] } {
  const lines = text.split("\n");

  // ── S-2500 table ──────────────────────────────────────────────────────────
  // Each data row has exactly 4 whitespace-separated tokens:
  //   MM/AAAA   <baseCP>   <baseCPDec>   <baseFGTS>
  // This unique 4-token structure only appears in the "eSocial - Evento S-2500" table.
  const brAmountRe = /^\d{1,3}(?:\.\d{3})*,\d{2}$/;
  const periodRe   = /^\d{2}\/\d{4}$/;
  const s2500Map   = new Map<string, { cp: number; cpDec: number; fgts: number }>();

  let inS2500 = false;
  for (const line of lines) {
    if (line.includes("eSocial - Evento S-2500")) { inS2500 = true; continue; }
    if (!inS2500) continue;

    const tokens = line.trim().split(/\s+/).filter(Boolean);
    if (
      tokens.length === 4 &&
      periodRe.test(tokens[0]) &&
      brAmountRe.test(tokens[1]) &&
      brAmountRe.test(tokens[2]) &&
      brAmountRe.test(tokens[3])
    ) {
      const [mm, yyyy] = tokens[0].split("/");
      const perRef = `${yyyy}-${mm}`;
      // Last occurrence wins (same period appears on multiple PDF pages)
      s2500Map.set(perRef, {
        cp:    parseBr(tokens[1]),
        cpDec: parseBr(tokens[2]),
        fgts:  parseBr(tokens[3]),
      });
    }
  }

  const s2500: S2500Row[] = [...s2500Map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([perRef, v]) => ({
      perRef,
      baseCP:    fmtBr(v.cp),
      baseCPDec: fmtBr(v.cpDec),
      baseFGTS:  fmtBr(v.fgts),
    }));

  // ── S-2501 sections ───────────────────────────────────────────────────────
  // Three named sections in the body of the PDF:
  //   "Nome: CONTRIBUIÇÃO SOCIAL SEGURADO (RECOLHER À PREVIDÊNCIA)" → código 108251
  //   "Nome: CONTRIBUIÇÃO SOCIAL EMPRESA"                           → código 113851
  //   "Nome: SEGURO DE ACIDENTE DO TRABALHO (SAT)"                  → código 164651
  //
  // Column position of the target value is identified from the header line and
  // then extracted from each data row by character position.
  //
  // December months have 2 rows (regular + 13th salary) → SUM both.

  const seguradoMap = new Map<string, number>();
  const empresaMap  = new Map<string, number>();
  const satMap      = new Map<string, number>();

  type Sect = "none" | "segurado" | "empresa" | "sat";
  let sect: Sect = "none";
  let colSegurado = -1;
  let colEmpresa  = -1;
  let colSAT      = -1;

  // Data rows start with 4+ leading spaces then MM/AAAA
  const dataRowRe = /^\s{4,}(\d{2})\/(\d{4})\s/;

  for (const line of lines) {
    // ── Section transitions ─────────────────────────────────────────────────
    if (line.includes("CONTRIBUIÇÃO SOCIAL SEGURADO (RECOLHER")) {
      sect = "segurado"; colSegurado = -1; continue;
    }
    if (line.includes("CONTRIBUIÇÃO SOCIAL EMPRESA")) {
      sect = "empresa";  colEmpresa  = -1; continue;
    }
    if (line.includes("SEGURO DE ACIDENTE DO TRABALHO (SAT)")) {
      sect = "sat";      colSAT      = -1; continue;
    }
    if (sect === "none") continue;

    // ── Column header detection (updates on each page-break repeat) ─────────
    if (sect === "segurado" && line.includes("Segurado (G)")) {
      const idx = line.indexOf("Segurado (G)");
      if (idx >= 0) { colSegurado = idx; continue; }
    }
    if (sect === "empresa" && line.includes("Devido Empresa (C)")) {
      const idx = line.indexOf("Devido Empresa (C)");
      if (idx >= 0) { colEmpresa = idx; continue; }
    }
    if (sect === "sat" && line.includes("Devido SAT (C)")) {
      const idx = line.indexOf("Devido SAT (C)");
      if (idx >= 0) { colSAT = idx; continue; }
    }

    // ── Data row ─────────────────────────────────────────────────────────────
    const pm = line.match(dataRowRe);
    if (!pm) continue;
    const perRef = `${pm[2]}-${pm[1]}`;

    if (sect === "segurado" && colSegurado >= 0) {
      const v = extractNumericAt(line, colSegurado, 28);
      if (v > 0) seguradoMap.set(perRef, (seguradoMap.get(perRef) ?? 0) + v);
    } else if (sect === "empresa" && colEmpresa >= 0) {
      const v = extractNumericAt(line, colEmpresa, 28);
      if (v > 0) empresaMap.set(perRef, (empresaMap.get(perRef) ?? 0) + v);
    } else if (sect === "sat" && colSAT >= 0) {
      const v = extractNumericAt(line, colSAT, 28);
      if (v > 0) satMap.set(perRef, (satMap.get(perRef) ?? 0) + v);
    }
  }

  const allPeriods = new Set([
    ...seguradoMap.keys(),
    ...empresaMap.keys(),
    ...satMap.keys(),
  ]);

  const s2501: S2501Row[] = [...allPeriods]
    .sort()
    .map(perRef => ({
      perRef,
      devidoSegurado: fmtBr(seguradoMap.get(perRef) ?? 0),
      devidoEmpresa:  fmtBr(empresaMap.get(perRef) ?? 0),
      devidoSAT:      fmtBr(satMap.get(perRef) ?? 0),
    }));

  return { s2500, s2501 };
}

// ─── route ─────────────────────────────────────────────────────────────────

router.post("/parse-calcul-pdf", upload.single("pdf"), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "Nenhum arquivo PDF enviado" });
    return;
  }

  const tmpPath = req.file.path;
  try {
    const { stdout } = await execFileP("pdftotext", ["-layout", tmpPath, "-"]);
    const result = parseLayoutText(stdout);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: "Falha ao processar o PDF. Verifique se é um PDF válido de cálculo judicial." });
  } finally {
    await fs.unlink(tmpPath).catch(() => {});
  }
});

export default router;
