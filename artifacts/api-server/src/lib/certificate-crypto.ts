import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

const ENCRYPTED_PASSWORD_PREFIX = "enc:v1:";
const AES_KEY_LENGTH = 32;
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

function getMasterKey(): Buffer {
  const configuredKey = process.env.CERT_ENCRYPTION_KEY?.trim();
  if (!configuredKey) {
    throw new Error("CERT_ENCRYPTION_KEY secret is required");
  }

  // Derive a fixed 256-bit AES key from the Replit Secret. The Secret itself
  // is never logged or persisted; this also accepts high-entropy text values.
  return createHash("sha256")
    .update(configuredKey, "utf8")
    .digest()
    .subarray(0, AES_KEY_LENGTH);
}

export function encryptCertificatePassword(password: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", getMasterKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(password, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    ENCRYPTED_PASSWORD_PREFIX.slice(0, -1),
    iv.toString("base64"),
    authTag.toString("base64"),
    ciphertext.toString("base64"),
  ].join(".");
}

export function decryptCertificatePassword(encryptedPassword: string): string {
  if (!encryptedPassword.startsWith(ENCRYPTED_PASSWORD_PREFIX.slice(0, -1) + ".")) {
    throw new Error("Senha do certificado não está criptografada no formato esperado");
  }

  const parts = encryptedPassword.split(".");
  if (parts.length !== 4 || parts[0] !== "enc:v1") {
    throw new Error("Senha do certificado criptografada em formato inválido");
  }

  const iv = Buffer.from(parts[1], "base64");
  const authTag = Buffer.from(parts[2], "base64");
  const ciphertext = Buffer.from(parts[3], "base64");
  if (
    iv.length !== IV_LENGTH ||
    authTag.length !== AUTH_TAG_LENGTH ||
    ciphertext.length === 0
  ) {
    throw new Error("Senha do certificado criptografada em formato inválido");
  }

  try {
    const decipher = createDecipheriv("aes-256-gcm", getMasterKey(), iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error("Não foi possível descriptografar a senha do certificado");
  }
}

export function isEncryptedCertificatePassword(value: string): boolean {
  return value.startsWith(ENCRYPTED_PASSWORD_PREFIX.slice(0, -1) + ".");
}