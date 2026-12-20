# Anything. — The Couple’s Food Decider

> *“What you want to eat?”*  
> *“Anything.”*  
> *37 rejections later…*

Built by **[MAT Solutions](https://matsolutions.gy)** (Georgetown, Guyana) after a TikTok viewer commented **“I need this”** on our *Family Tech Support* skit — completely **free, open source (MIT), with zero API keys in the browser and zero tracking**.

**Live App:** [https://matsolutions.gy/anything/](https://matsolutions.gy/anything/)

---

## What It Does

1. **Fridge to feast** — Add 1–4 photos of your fridge, freezer, pantry or counter (drag and drop, browse, or the phone camera). Photos are resized on-device (max 960px, JPEG 0.82), then a three-stage scan (vision scan → ingredient ledger → meal craft) calls `POST ./api/scan.php`. Edit the ingredient list, re-plan, then swipe or browse the meals and cook from a recipe sheet with step check-offs and built-in timers. **Try the sample fridge** runs the whole flow offline, and the app falls back to the demo whenever the scanner is unreachable.
2. **Swipe (“She said anything”)** — Opens on Fried Chicken & Chips, then Fried Fish & Bake, with a live rejection counter up to the legendary 37. Every Nah and Yes updates an 11-flavour taste vector that re-ranks the rest of the deck and explains itself (“Not chicken, not fish… shifting toward rich & saucy”). The winner sheet links to Google Maps and WhatsApp and saves a verdict card PNG drawn locally on a canvas.
3. **Couple match (no server)** — Partner A swipes a secret round and sends one `#m=...` link. Partner B swipes blind; only shared picks show.
4. **Surprise me** — A 60fps canvas wheel with a veto that still counts as a rejection.
5. **Your own spots** — Add local restaurants or dishes, saved only in your browser.

## Fridge scanner setup (optional)

Copy `.env.example` to `~/domains/private/anything.env` (outside `public_html`, `chmod 600`) and add your key. Without it, `scan.php` answers `503 NO_KEY` and the app offers the demo scan.

## Security by Design

- **No keys in the frontend.** The scanner key lives server-side, outside the web root.
- **No dependencies, no build step.** Plain ES modules, HTML and CSS.
- **Strict CSP:** `script-src 'self'`, `connect-src 'self'`, `img-src 'self' data: blob:`.
- **Safe DOM rendering:** user and API text goes through `textContent` only.

See [SECURITY.md](./SECURITY.md) for the details and [CREDITS.md](./CREDITS.md) for photo licences.

## Run Locally

```bash
php -S 127.0.0.1:8080        # full app incl. ./api (scanner answers NO_KEY without a key)
# or any static server — the fridge mode falls back to the demo scan
python3 -m http.server 8080
```

## License

[MIT](./LICENSE) — Fork it, add your city’s favorite food spots, and make dinner decisions painless.
