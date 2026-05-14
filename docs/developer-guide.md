# adi_s — Developer Guide

## Prerequisites

- **Node.js 24 LTS** — `node --version` should output `v24.x.x`
- **npm** — comes with Node
- A `.env` file with credentials (see below)

## Setup

```bash
git clone <repo-url>
cd adi_s
npm install
cp .env.example .env
# Fill in your credentials in .env
```

## Environment Variables

adi_s uses **Node's native env-file support** — no `dotenv` package. All secrets
are loaded at process start via the `--env-file` flag:

```bash
node --env-file=.env dist/main.js validate ./inputs/elena-voss
```

See `.env.example` for the full list of required keys and documentation.

### Required for `adi_s run`
| Variable | Description |
|---|---|
| `OPENAI_API_KEY` | OpenAI API key. Never commit this value. |
| `ADI_S_MODEL` | Optional. Override the AI model. Default: `gpt-5.4` |

### Required for `adi_s push`
| Variable | Description |
|---|---|
| `SHOPIFY_STORE_DOMAIN` | e.g. `your-gallery.myshopify.com` |
| `SHOPIFY_ADMIN_API_ACCESS_TOKEN` | Admin API token from Dev Dashboard |
| `SHOPIFY_API_SECRET_KEY` | App secret from Dev Dashboard |

## Shopify Custom App Registration

**Important:** As of Jan 1, 2026, new custom apps must be registered via the
**Shopify Dev Dashboard** at `partners.shopify.com`. The legacy "Apps and sales
channels → Develop apps" admin path is closed for new apps.

1. Sign in at [partners.shopify.com](https://partners.shopify.com)
2. Go to **Apps → Create app → Custom app**
3. Set scopes: `write_products`, `read_products`
4. Install on your development store
5. Copy the **Admin API Access Token** and **API Secret Key** to your `.env`

## Development Commands

```bash
# Run tests (Vitest)
npm test

# Type-check without emitting
npm run type-check

# Lint (ESLint v9 flat config)
npm run lint

# Format code (Prettier)
npm run format

# Build production bundle (tsup)
npm run build

# Run CLI without build step (tsx)
npm run dev -- validate ./inputs/elena-voss
```

## Input Directory Structure

Each artist gets a single folder. Products live as direct subfolders alongside
`artist.yaml`. Number-prefixing the product folders controls display order.

```
inputs/
  <artist-slug>/
    artist.yaml                  # Artist info only (name, social links, founder notes)
    01-summer-bronze/            # Product folder — number prefix = display order
      product.yaml               # Product metadata
      01_hero.jpg                # Images sorted alphabetically → upload order
      02_detail.jpg
    02-untitled-figure/
      product.yaml
      01_hero.jpg
    collection_image.jpg         # Optional — Shopify collection admin image
```

### `artist.yaml` Format

```yaml
artistName: "Elena Voss"
socialLinks:
  - platform: instagram
    url: "https://instagram.com/elenavoss"
  - platform: website
    url: "https://elenavoss.com"
founderNotes: |
  Elena works in cast bronze using the lost-wax method.
  Her studio is in Berlin. She has shown at several Berlin galleries.
```

### `product.yaml` Format

```yaml
name: "Summer Bronze No. 1"
purchaseMode: priced          # or: contact_for_price
price: 3500                   # required when purchaseMode=priced
dimensions: "42 × 15 × 12 cm"
material: "Cast bronze, lost-wax method"
editionInfo: "Edition of 7"
group: "summer-bronze"        # optional — groups products into a Shopify series collection
```

**Ordering products:** Rename folders with a numeric prefix (`01-`, `02-`) to
control the sequence. The tool sorts product folders alphabetically, so prefixes
give you deterministic ordering without editing any YAML file.

**Grouping into series:** Set `group` to the same slug on multiple products to
collect them into a named series collection on Shopify (e.g. `group: "summer-bronze"`
creates a "Summer Bronze" collection containing all products with that group value).
Every product always appears in the main artist collection regardless of grouping.
Leave `group` out for standalone products. The slug must be lowercase letters,
numbers, and hyphens only (e.g. `summer-bronze`, not `Summer Bronze`).

## Commands

### `adi_s validate <input-dir>`

Validates the input directory without spending AI tokens. Use this to catch
structural errors before a full run.

```bash
node --env-file=.env dist/main.js validate ./inputs/elena-voss
```

Exit codes: `0` success, `1` validation failure.

### `adi_s run <input-dir>`

Executes the full AI pipeline (Research → Content → QA → Executor → Render).
No Shopify calls are made during `run` — payloads are saved locally.

```bash
node --env-file=.env dist/main.js run ./inputs/elena-voss
```

Exit codes: `0` success, `1` validation/config failure, `2` QA blocked.

### `adi_s push <run-dir>`

Pushes a completed run's payloads to Shopify as draft products. Idempotent.

```bash
node --env-file=.env dist/main.js push ./outputs/elena-voss/run_20260514_153000_a1b2
```

Exit codes: `0` success, `3` push failure.

### `adi_s render <run-dir>`

Regenerates `preview.html` and `lovable_prompt.md` from a completed run without
re-running AI agents. Output is saved to a sibling `renders/<render_id>/` subdir.

```bash
node --env-file=.env dist/main.js render ./outputs/elena-voss/run_20260514_153000_a1b2
node --env-file=.env dist/main.js render ./outputs/elena-voss/run_... --design-mood "warm, intimate, studio feel"
```

## Architecture

See `_bmad-output/planning-artifacts/architecture.md` for the full architecture
decision document covering all technical choices.
