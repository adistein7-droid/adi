# adi_s

AI-powered artist onboarding and Shopify product listing generator for the Guzmmelier gallery.

> 👉 **Setting up on a new computer?** Start with **[GETTING_STARTED.md](GETTING_STARTED.md)** — a step-by-step guide for non-technical users.

## What it does

Given a structured input directory (artist metadata + product images), `adi_s`:

1. **Validates** the input without spending AI tokens
2. **Runs** a 4-agent AI pipeline (Research → Content → QA → Executor) to produce gallery-quality copy, SEO fields, and Shopify-ready payloads — saved locally
3. **Pushes** the persisted payloads to Shopify as draft products (never auto-published)
4. **Renders** `preview.html` for local review before push

## Platform overview

The **public site** (`guzmmelier-site`) is separate from this CLI. Hosting is **Cloudflare Pages**.

The site's **base React/Tailwind code** was originally scaffolded in Lovable and exported to Git; we left Lovable to cut costs and edit the site in Cursor instead of pasting Lovable prompts. See **[docs/platform-architecture.md](docs/platform-architecture.md)** for the full map (Lovable → Hostinger → Cloudflare).

## Quick Start

```bash
# Prerequisites: Node 24 LTS
node --version  # should be v24.x.x

npm install
cp .env.example .env
# Edit .env with your OPENAI_API_KEY and Shopify credentials

# Validate an input directory (no AI tokens)
node --env-file=.env dist/main.js validate ./inputs/elena-voss

# Run the full pipeline
node --env-file=.env dist/main.js run ./inputs/elena-voss

# Push to Shopify
node --env-file=.env dist/main.js push ./outputs/elena-voss/run_<id>

# Open the local store dashboard in your browser (no AI tokens)
node --env-file=.env dist/main.js dashboard
```

## Store dashboard

`adi_s dashboard` starts a professional web console on your own computer
(default `http://127.0.0.1:4317`) so you can run the store almost on autopilot —
**upload → approve → everything else runs**:

- **Command Center** — a decision inbox of everything that needs you (drafts to publish, runs not yet pushed, new artist folders, order flags) with one-click actions, plus store health and key stats
- **While you were away** — activity timeline since your last visit (orders, pipeline runs, enhance previews, and product-count changes), with a friendly "all quiet" state when nothing happened
- **Store & items** — search/filter the catalog, upload a new item as a draft, bulk-publish drafts, and publish/unpublish or fix prices (each live change is confirmed)
- **Orders** — live order list with fulfillment status (clear empty state until your first sale)
- **Onboard artist** — guided wizard: choose folder → validate → run the agents → review the preview → push drafts → publish
- **Agents** — every pipeline run, its artifacts, and an inline page preview
- **AI maintenance** — *optional, clearly marked* `enhance` (these spend OpenAI tokens)

Only the steps marked **Spends tokens** call OpenAI; everything else uses the
Shopify Admin API and costs nothing. Your credentials stay on your machine — the
browser never sees them. Use `--port`, `--host`, or `--no-open` to customize.

## Requirements

- **Node.js 24 LTS** — credentials loaded via `node --env-file=.env` (no dotenv package)
- **OpenAI API key** — for `adi_s run`
- **Shopify custom app** — for `adi_s push` (see [Developer Guide](docs/developer-guide.md))

## Development

```bash
npm test          # run test suite
npm run lint      # ESLint v9
npm run build     # tsup production bundle
npm run dev -- --help   # run CLI via tsx (no build step)
```

## Documentation

- **[docs/platform-architecture.md](docs/platform-architecture.md)** — **start here** — full platform map
- **[GETTING_STARTED.md](GETTING_STARTED.md)** — non-technical step-by-step setup and first run
- [docs/cloudflare-migration.md](docs/cloudflare-migration.md) — site hosting setup
- [docs/staging-site.md](docs/staging-site.md) — test vs live workflow
- [docs/user-guide.md](docs/user-guide.md) — operator commands
- [AGENTS.md](AGENTS.md) — Cursor agent instructions
- [Developer Guide](docs/developer-guide.md) — credentials, input format, commands
- [Headless architecture](docs/headless-shopify-architecture.md) — Shopify metafields & collections
- [CLI architecture](/_bmad-output/planning-artifacts/architecture.md) — adi_s pipeline decisions (BMAD)
