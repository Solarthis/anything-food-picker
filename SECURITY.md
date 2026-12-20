# Security Architecture

**Anything.** keeps a **zero-secret frontend** and a small, hardened PHP surface for the optional fridge scanner:

1. **Zero API Keys in the Frontend:** No keys or tokens exist in any HTML, CSS or JS file. The optional fridge scanner (`api/scan.php`, `api/photo.php`) reads its key server-side from `~/domains/private/anything.env`, outside the web root. Nearby searches use keyless Google Maps search URLs.
2. **Same-Origin Only (`connect-src 'self'`):** The browser may only call this site's own `./api/` endpoints. `img-src 'self' data: blob:` allows local photo previews and the generated verdict PNG, nothing third-party. Enforced via both `<meta>` and HTTP `Content-Security-Policy` headers.
3. **Fridge Photos:** Resized on-device (max 960px, JPEG 0.82) before upload, validated by magic bytes server-side, rate-limited per IP and per day, and never written to disk. If the scanner is offline, the app falls back to a fully local demo.
4. **Zero-Server 2-Player Couple Match:** Partner picks are encoded strictly as allowlisted built-in 2-character dish IDs inside the URL fragment (`#m=...`), which browsers never transmit to servers in HTTP requests. Decoded payloads are length-capped, character-validated, and checked against the static dish ID allowlist.
5. **XSS & Injection Defense:** All dynamic strings (custom dish names, partner name, ingredient edits, every field returned by the scanner) are rendered strictly via `textContent` and DOM builders and never interpolated into `innerHTML`. `script-src 'self'` blocks inline scripts and inline event handlers. Image sources are restricted to `./assets/`, `./api/photo.php?`, `data:` and `blob:`.
6. **Hardened HTTP Headers:** `.htaccess` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, strict CSP, and deny every dotfile (`.env`, `.git`).

If you spot a security issue, please open a GitHub issue or contact **MAT Solutions** at [matsolutions.gy](https://matsolutions.gy).
