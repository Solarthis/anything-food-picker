# Security Architecture

**Anything.** is intentionally engineered with a **zero-secret, zero-backend attack surface**:

1. **Zero API Keys or Credentials:** No Google Maps API keys, no LLM keys, no database credentials, and no third-party SDK tokens exist anywhere in the codebase or deployed bundle. Nearby searches use keyless standard Google Maps search URLs (`https://www.google.com/maps/search/?api=1&query=...`).
2. **Zero Network Calls (`connect-src 'none'`):** Enforced via both `<meta>` and HTTP `Content-Security-Policy` headers — the app cannot exfiltrate data or talk to unauthorized endpoints.
3. **Zero-Server 2-Player Couple Match:** Partner picks are encoded strictly as allowlisted built-in 2-character dish IDs inside the URL fragment (`#m=...`), which browsers never transmit to servers in HTTP requests. Decoded payloads are length-capped, character-validated, and checked against the static dish ID allowlist.
4. **XSS & Injection Defense:** All dynamic user strings (custom dish names, optional partner name) are rendered strictly via `textContent` and never interpolated into `innerHTML`. `script-src 'self'` blocks inline script execution.
5. **Hardened HTTP Headers:** `.htaccess` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and strict CSP.

If you spot a security issue, please open a GitHub issue or contact **MAT Solutions** at [matsolutions.gy](https://matsolutions.gy).
