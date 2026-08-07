import { Router } from "express";
import { db, certificatesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import forge from "node-forge";
import {
  ListCertificatesResponseItem,
  UploadCertificateBody,
  DeleteCertificateParams,
} from "@workspace/api-zod";
import { encryptCertificatePassword } from "../lib/certificate-crypto.js";

const router = Router();

router.get("/certificates", async (req, res): Promise<void> => {
  const certs = await db.select().from(certificatesTable).orderBy(certificatesTable.createdAt);
  const safe = certs.map((c) => ({
    id: c.id,
    name: c.name,
    cpf: c.cpf,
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
  const { name, cpf, pfxBase64, password } = parsed.data;
  const [cert] = await db
    .insert(certificatesTable)
    .values({ name, cpf, pfxBase64, password: encryptCertificatePassword(password) })
    .returning();
  res.status(201).json({
    id: cert.id,
    name: cert.name,
    cpf: cert.cpf,
    validUntil: cert.validUntil ?? null,
    createdAt: cert.createdAt.toISOString(),
  });
});

router.post("/certificates/generate-test", async (req, res): Promise<void> => {
  try {
    const cpf = (req.body?.cpf as string | undefined)?.replace(/\D/g, "") || "12345678901";
    const password = "teste123";

    const keys = forge.pki.rsa.generateKeyPair(2048);
    const cert = forge.pki.createCertificate();
    cert.publicKey = keys.publicKey;
    cert.serialNumber = Date.now().toString(16);

    const now = new Date();
    const expires = new Date(now);
    expires.setFullYear(expires.getFullYear() + 1);
    cert.validity.notBefore = now;
    cert.validity.notAfter = expires;

    const attrs = [
      { name: "commonName", value: cpf },
      { name: "organizationName", value: "Empresa Teste eSocial" },
      { name: "countryName", value: "BR" },
    ];
    cert.setSubject(attrs);
    cert.setIssuer(attrs);
    cert.setExtensions([
      { name: "basicConstraints", cA: false },
      { name: "keyUsage", digitalSignature: true, nonRepudiation: true },
    ]);
    cert.sign(keys.privateKey, forge.md.sha256.create());

    const p12Asn1 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], password, {
      algorithm: "3des",
    });
    const p12Der = forge.asn1.toDer(p12Asn1);
    const pfxBase64 = Buffer.from(p12Der.getBytes(), "binary").toString("base64");

    const [saved] = await db
      .insert(certificatesTable)
      .values({
        name: `Certificado de Teste (${cpf})`,
        cpf,
        pfxBase64,
        password: encryptCertificatePassword(password),
        validUntil: expires.toISOString().slice(0, 10),
      })
      .returning();

    res.status(201).json({
      id: saved.id,
      name: saved.name,
      cpf: saved.cpf,
      validUntil: saved.validUntil ?? null,
      createdAt: saved.createdAt.toISOString(),
    });
  } catch (err) {
    req.log.error(err, "generate-test-cert failed");
    res.status(500).json({ error: "Falha ao gerar certificado de teste" });
  }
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
