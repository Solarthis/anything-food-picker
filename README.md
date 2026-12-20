# Anything. — The Couple’s Food Decider

> *“What you want to eat?”*  
> *“Anything.”*  
> *37 rejections later…*

Built by **[MAT Solutions](https://matsolutions.gy)** (Georgetown, Guyana) after a TikTok viewer commented **“I need this”** on our *Family Tech Support* skit — completely **free, open source (MIT), 100% client-side, with zero API keys and zero tracking**.

**Live App:** [https://matsolutions.gy/anything/](https://matsolutions.gy/anything/)

---

## What It Does

1. **Swipe Mode (“She Said Anything”)** — Drag-to-swipe (or tap `Nah` / `Yes!`, or use `←` / `→` / `Z` keys) through 42 curated Guyanese classics, quick bites, and date-night dishes, complete with an escalating **Rejection Counter** that celebrates hitting **37 rejections**.
2. **2-Player Blind Couple Match (Zero Server!)** — Partner A swipes a secret round and sends a single `#m=...` link on WhatsApp. Partner B swipes blind on their own phone and the app reveals **only mutual matches** — zero accounts, zero backend database, zero PII stored.
3. **“Surprise Me” Wheel** — A smooth 60fps canvas roulette wheel with a **Veto** button that still counts toward your rejections.
4. **Custom Local Spots** — Add your own neighborhood restaurants or dishes (saved strictly in your browser’s `localStorage`).
5. **Keyless Nearby Lookup & WhatsApp Share** — One tap opens nearby spots in Google Maps or sends the final verdict straight to WhatsApp.

## Security by Design

- **Zero API keys** — nothing to leak, steal, or rack up surprise bills.
- **Zero dependencies / zero build step** — plain ES modules, HTML, and CSS.
- **Strict Content Security Policy** (`script-src 'self'`, `connect-src 'none'`).
- **Safe DOM rendering** — all user-supplied text uses `textContent` only.

See [SECURITY.md](./SECURITY.md) for full details.

## Run Locally

Just serve the folder with any static server:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## License

[MIT](./LICENSE) — Fork it, add your city’s favorite food spots, and make dinner decisions painless.
