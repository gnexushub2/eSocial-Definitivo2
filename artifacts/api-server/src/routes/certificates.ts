import { Router } from "express";
import { db, certificatesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  ListCertificatesResponseItem,
  UploadCertificateBody,
  DeleteCertificateParams,
} from "@workspace/api-zod";

const router = Router();

router.get("/certificates", async (req, res): Promise<void> => {
  const certs = await db.select().from(certificatesTable).orderBy(certificatesTable.createdAt);
  const safe = certs.map((c) => ({
    id: c.id,
    name: c.name,
    cnpj: c.cnpj,
    validUntil: c.validUntil ?? null,
    createdAt: c.createdAt.toISOString(),
  }));
  res.json(safe);
});

router.post("/certificates", async (req, res): Promise<void> => {
  const parsed = UploadCertificateBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { name, cnpj, pfxBase64, password } = parsed.data;
  const [cert] = await db
    .insert(certificatesTable)
    .values({ name, cnpj, pfxBase64, password })
    .returning();
  res.status(201).json({
    id: cert.id,
    name: cert.name,
    cnpj: cert.cnpj,
    validUntil: cert.validUntil ?? null,
    createdAt: cert.createdAt.toISOString(),
  });
});

router.delete("/certificates/:id", async (req, res): Promise<void> => {
  const params = DeleteCertificateParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  await db.delete(certificatesTable).where(eq(certificatesTable.id, params.data.id));
  res.sendStatus(204);
});

export default router;
