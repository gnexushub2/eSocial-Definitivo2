---
name: Transmission detail emission metadata
description: How emission-process metadata should cross the transmission API and UI boundary
---

The transmission detail should expose `procEmi` and `verProc` as scalar, event-specific fields derived from persisted event data. The UI may include those scalars in an export, but must not serialize React elements, query objects, mutation objects, or other framework-owned objects.

**Why:** Browser/dev tooling reports a circular JSON error when framework objects are passed to JSON serialization. Keeping the export payload as a plain data projection also makes the detail contract stable and safe.

**How to apply:** When adding transmission metadata, update the OpenAPI contract first, regenerate the clients, return only plain JSON-compatible values from the server, and keep protocol consultation actions independent from the detail presentation.