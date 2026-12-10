<p align="center">
  <img src="assets/hero-banner.svg" alt="City Desk" width="100%">
</p>

<h1 align="center">City Desk</h1>

<p align="center">Deterministic static site compiler that builds 1,000 trade × city HTML pages and serves them from a zero-dependency Python 3 daemon on <code>127.0.0.1:8087</code>.</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-2.5.0-blue?style=flat-square" alt="version 2.5.0">
  <img src="https://img.shields.io/badge/license-MIT-green?style=flat-square" alt="license MIT">
  <img src="https://img.shields.io/badge/node-zero--dep-lightgrey?style=flat-square" alt="zero-dependency Node build">
  <img src="https://img.shields.io/badge/python-3 stdlib only-yellow?style=flat-square" alt="Python 3 standard library only">
</p>

| Pages | Trades | Cities | Local port |
| ---: | ---: | ---: | ---: |
| 1,000 | 20 | 50 | `127.0.0.1:8087` |

## 30-Second Quickstart

```bash
git clone https://github.com/1nc0gn30/city-desk.git
cd city-desk

# Compile all 1,000 pages, sitemaps, and JSON indexes into site/
node build.js

# Serve the compiled site plus the REST API on 127.0.0.1:8087
python3 server.py --host 127.0.0.1 --port 8087
```

Open `http://127.0.0.1:8087`, or check the daemon:

```bash
curl -s http://127.0.0.1:8087/health
python3 server.py --status --json
```

```mermaid
flowchart LR
    D[data.js<br/>20 trades + 50 cities] --> B(build.js<br/>compile + invariant checks)
    C[config.js<br/>origin + reply-to] --> B
    B --> S[site/<br/>1,000 pages + indexes + JSON]
    S --> P(server.py :8087<br/>static + REST API)
    E[city_engine.js<br/>estimator + export] --> S
```

## What It Does

`city-desk` compiles 20 service trade blueprints (`painters`, `roofers`, `plumbers`, `electricians`, `hvac`, `landscapers`, `carpenters`, `cleaners`, `concrete`, `drywall`, `fencing`, `flooring`, `gutters`, `handyman`, `insulation`, `locksmith`, `masonry`, `pest-control`, `siding`, `tree-service`) across 50 mid-size US cities into standalone, zero-framework HTML documents in `site/`.

Each compiled page includes:

- Deterministic copy rotation (FNV-1a hash seeded per city and trade), checked at build time for duplicate titles, broken internal links, and banned hype phrases.
- 60-second ballpark written price estimator with URL query personalization (`?biz=...&phone=...&email=...&city=...`).
- Embedded `Schema.org` `@graph` (`LocalBusiness` / `Service`, `WebApplication`, `FAQPage` JSON-LD), canonical tags, `sitemap.xml`, `robots.txt`, `llms.txt`, and `.well-known/mcp.json` (Model Context Protocol resource descriptor for `api/services.json` and `offers.json`).
- Client-side single-file HTML bundle exporter (`city_engine.js`) so contractors can download a self-contained `.html` file for static hosting.
- Editorial typography from `style.css` (plain CSS custom properties such as `--ink` / `--paper` / `--card` / `--line`); teams porting pages to Google Material 3 can map those tokens to its surface roles.

## CLI & API

| Command | Source | Purpose |
| :--- | :--- | :--- |
| `node build.js` / `npm run build` | `build.js` | Compile 1,000 pages, sitemaps, and JSON indexes into `site/` |
| `python3 server.py --host 127.0.0.1 --port 8087` | `server.py` | Serve `site/` plus REST API (defaults `127.0.0.1`, `8087`) |
| `python3 server.py --status --json` | `server.py` | Print service metadata (`--status`, `--json`, `--version` / `-v`) |
| `python3 bin/city-desk-tui --json` | `bin/city-desk-tui` | Braille telemetry; add `--benchmark` or `--frames N` (default 18) |
| `npm test` | `test/build.test.js` | Node built-in suite: rebuilds pages, checks links, titles, sitemap, 404s |
| `npm run serve` / `npm start` | `package.json` | Static-only alternates: `npx serve site -l 8087` / `python3 -m http.server 8087 --directory site` |

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Daemon health, uptime, port (`8087`), trade/city/page counts |
| `GET` | `/api/status`, `/api/info` | Service metadata, `site/` directory path, workbench links |
| `GET` | `/api/trades`, `/api/services` | Catalog of 20 trade blueprints and baseline pricing |
| `GET` | `/api/cities` | Indexed US city slugs and state codes |
| `POST` | `/api/synth`, `/api/generate` | Assemble a personalized preview URL for `{trade, city, biz, phone}` |
| `GET` | `/offers.json` | Manifest of 1,000 compiled `{city, state, service, price, path}` routes |
| `GET` | `/.well-known/mcp.json` | Static Model Context Protocol resource descriptor |

Preview-URL example:

```bash
curl -s -X POST http://127.0.0.1:8087/api/synth \
  -H 'Content-Type: application/json' \
  -d '{"trade":"painters","city":"boise-id","biz":"Apex Craftsman","phone":"(948) 204-7987"}'
```

<details>
<summary>Repository tree</summary>

```text
city-desk/
├── assets/hero-banner.svg     # Hero banner (this README header)
├── build.js                   # Zero-dependency Node.js static compiler + invariant checker
├── data.js                    # 20 trade blueprints & 50 city definitions
├── config.js                  # Canonical origin (https://city-desk.netlify.app), studio label, reply-to
├── city_engine.js             # Client personalization, price estimator & HTML bundle exporter
├── style.css                  # Editorial typography & responsive layout stylesheet
├── server.py                  # Python 3 ThreadingHTTPServer & REST API (:8087)
├── bin/city-desk-tui          # Terminal Braille telemetry & benchmark utility
├── site/                      # Compiled output (1,000 trade×city pages + indexes + JSON APIs)
├── test/build.test.js         # Node.js built-in test suite (links, titles, sitemap, 404s)
├── scripts/verify_ui.py       # UI check via `npm run test:ui`
├── netlify.toml               # Static hosting config (real 404s, no SPA catch-all rewrite)
└── LICENSE                    # MIT
```

</details>

## Testing & Verification

```bash
npm test
python3 server.py --status --json
```

`npm test` runs `node test/build.test.js`: it recompiles all 1,000 pages and validates internal links, unique `<title>` tags, `sitemap.xml` parity, template placeholder hygiene, and 404 routing. `npm run test:ui` runs `python3 scripts/verify_ui.py`.

Reference links: [Zoth Studio Dossier](https://zoth.nullai.tech/tools/city-desk) · live mirror [https://city-desk.netlify.app](https://city-desk.netlify.app).

## Support

City Desk is free and open-source with zero paywalls. Optional support:

- [Buy Us a Coffee (Stripe)](https://buy.stripe.com/3cIfZg27PdKo2D64Ocfw40X)

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 Neal Frazier Tech ([@1nc0gn30](https://1nc0gn30.si)) · [NullAI Platform](https://nullai.tech). Version `2.5.0`.
