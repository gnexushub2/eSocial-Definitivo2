---
name: eSocial production endpoint diagnostics
description: Diagnosing production eSocial transport failures by endpoint
---

The production envio and consulta services use different hostnames. A successful lookup or HTTP response from the consulta hostname does not prove that the envio hostname is reachable. Diagnose each hostname independently before investigating XML or certificate content.

**Why:** A transmission can generate and sign the XML successfully, then fail before any eSocial response because the envio hostname cannot be resolved. The UI's transport message is intentionally generic, so DNS and TLS checks are needed to identify the cause.

**How to apply:** For a `xml_generated` transmission with the transport message, check DNS and HTTPS connectivity for the exact envio hostname, then inspect certificate/mTLS only if the host resolves and the TLS connection begins. Never replace the hostname with a hardcoded IP because TLS hostname validation and service routing depend on the official host.