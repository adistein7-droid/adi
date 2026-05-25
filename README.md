# adi_s

AI-powered artist onboarding and Shopify product listing generator for the Guzmmelier gallery.

> 👉 **Setting up on a new computer?** Start with **[GETTING_STARTED.md](GETTING_STARTED.md)** — a step-by-step guide for non-technical users.

## What it does

Given a structured input directory (artist metadata + product images), `adi_s`:

1. **Validates** the input without spending AI tokens
2. **Runs** a 4-agent AI pipeline (Research → Content → QA → Executor) to produce gallery-quality copy, SEO fields, and Shopify-ready payloads — saved locally
3. **Pushes** the persisted payloads to Shopify as draft products (never auto-published)
4. **Renders** a visual preview HTML and a Lovable-ready prompt for site integration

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
```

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

- **[GETTING_STARTED.md](GETTING_STARTED.md)** — non-technical step-by-step setup and first run
- [Developer Guide](docs/developer-guide.md) — setup, credentials, input format, commands
- [Architecture](/_bmad-output/planning-artifacts/architecture.md) — full decision document
