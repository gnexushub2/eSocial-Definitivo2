---
name: eSocial validation boundary
description: Validation for S-2500/S-2501 must be strict and run before XML serialization.
---

All eSocial identifiers, dates, competencies, UFs, municipalities, and domain fields must be validated at the server boundary immediately before XML generation. Invalid data must stop generation and transmission rather than being normalized to a default.

**Why:** Silent formatting and fallback values can create an XML that looks complete but is semantically different from the user's data and is later rejected by eSocial.

**How to apply:** Keep the validator aligned with the supplied v_S_01_03_00 XSD. Preserve full employer identifiers in XML, obtain existing worker matricula from the vínculo cadastro, and validate municipality code against the official IBGE source with fail-closed behavior.