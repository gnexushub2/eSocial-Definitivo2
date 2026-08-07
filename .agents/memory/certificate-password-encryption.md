---
name: Certificate password encryption
description: Certificate passwords are stored as authenticated AES-256-GCM envelopes using a Replit Secret-derived key.
---

Certificate passwords must be encrypted before persistence and decrypted only at the certificate-loading boundary. Legacy plaintext rows require a one-time migration before normal certificate use, and password values must never be returned or logged.

**Why:** Certificate credentials are high-impact secrets; authenticated encryption prevents silent tampering while the Secret keeps the encryption key out of source control.

**How to apply:** Preserve the encrypted envelope format and Secret-backed key derivation when changing certificate registration, loading, migration, or diagnostics.