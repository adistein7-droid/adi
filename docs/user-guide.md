# adi_s — User Guide

**Audience:** Adi (the founder/operator).  
**Updated:** 2026-06-15 (Lovable workflow removed — see `docs/platform-architecture.md`).

---

## Start here

| I want to… | Read |
|------------|------|
| Understand the whole system (history, architecture) | **`docs/platform-architecture.md`** |
| Set up Cloudflare hosting | `docs/cloudflare-migration.md` |
| Test site before going live | `docs/staging-site.md` |
| Run adi_s commands | This guide (below) |

---

## Quick status check

Run this anytime — **no AI tokens**, takes a few seconds:

```
adi_s doctor
```

You get **GREEN / YELLOW / RED** plus plain messages (Shopify connection, draft vs active products, last run, what to do next).

---

## Go live checklist (Epic 10 — Cloudflare Pages)

**Done:** collections reorganized, 22 active products, Storefront API wired, series 22/10/9/3, routes `/artists/` + `/works/`, image-first homepage, site in GitHub (`adistein7-droid/guzmmelier`).

**Your steps now:**

1. **Cloudflare Pages** — follow `docs/cloudflare-migration.md` (~30–45 min)
2. **Connect GitHub** repo `adistein7-droid/guzmmelier` → build command `npm run build`, output `dist`
3. **Env vars** in Cloudflare: `VITE_SHOPIFY_STORE_DOMAIN`, `VITE_SHOPIFY_STOREFRONT_TOKEN`, `NODE_VERSION=20`
4. **Staging:** enable preview deploys; `staging` branch → `staging.guzmmelier.com`; set `VITE_APP_ENV=staging` on preview
5. **Production:** `main` branch → `guzmmelier.com`
6. **Verify** — homepage, `/artists/itzik-mevorah`, inquire flow, SSL
7. **Cancel** Hostinger web hosting (if still active)
8. **`adi_s doctor`** — Shopify side should stay GREEN/YELLOW

**Site code changes:** edit in Cursor on `guzmmelier-site` → push `staging` → review → merge to `main`. See `docs/staging-site.md`.

**Shopify-only changes** (products, homepage mix): `adi_s push` / curation scripts — **no redeploy**.

**Storefront smoke test** (optional, from adi_s repo):
```bash
# Add SHOPIFY_STOREFRONT_ACCESS_TOKEN to adi_s .env first
node --env-file=.env scripts/storefront-smoke-test.mjs
```

---

## What adi_s does

You drop a new artist into an input folder (name, social links, products, images, optional notes). You run one command. A few minutes later you have:

- A **Shopify draft for every product** with title, description, vendor, type, tags, images, price/contact-mode, metafields, and collection assignment — ready to review and publish.
- A **UX/UI presentation brief** (`presentation-brief.md`) — paste into Cursor on `guzmmelier-site` to implement the artist page layout on `staging`
- A **page preview** (`preview.html` — open in your browser before push)
- After push + publish in Shopify, generic artist pages appear automatically; **series or branded layouts** need the presentation brief implemented in site code

> **Site origin:** The React base was scaffolded in Lovable once, exported to Git to cut costs. Site layout changes are commits on `guzmmelier-site`, not Lovable prompts.

You review, tweak the few things you want to change, and publish. **Total manual effort: ~15 minutes per artist instead of hours.**

You operate as the **approver**, not the assembler.

---

## The commands you use

| Command | What it does | Tokens? |
|---------|----------------|---------|
| `adi_s doctor` | Health check — start here if unsure | No |
| `adi_s validate <input-dir>` | Check input folder before a run | No |
| `adi_s run <input-dir>` | Full AI pipeline → local outputs only | Yes |
| `adi_s push <run-dir>` | Create/update Shopify drafts | No |
| `adi_s enhance [--collection X] [--apply]` | Polish existing Shopify listings | Yes (preview); apply writes Shopify |
| `npm run site:publish` | **Shopify curation + assets + local build check** — use `--skip-deploy`; deploy via Cloudflare (`git push`) | No |
| `adi_s jun brief` | **Jun daily brief** — orders, catalog, approval queue (no auto-actions) | No |
| `adi_s jun faq "…"` | FAQ answer suggest from knowledge base | No |
| `node --env-file=.env --import tsx scripts/set-homepage-curation.mjs --apply` | Homepage hero + mixed series grid only | No |
| `adi_s render <run-dir>` | Regenerate `preview.html` only | No |

### Legacy section — three core commands

### 1. `adi_s validate <input_dir>`

**What it does:** checks your input directory is complete and valid. **No AI runs. No tokens spent. No external calls.**

**When to use:** before any real run. Cheap sanity check.

**Example:**
```
adi_s validate ./artists/elena-voss/
```

**What you'll see:**
- ✓ if everything is valid
- A list of specific problems if not (e.g., "Product 2 is missing images", "Product 3 has no purchase mode set")
- Exit code `0` for valid, `1` for invalid

### 2. `adi_s run <input_dir>`

**What it does:** runs the full AI pipeline (Research → Content → QA → Executor) and saves all outputs locally. **NEVER touches Shopify.** Safe to run as many times as you want.

**Example:**
```
adi_s run ./artists/elena-voss/
```

**What you'll see** (live progress):
```
[adi_s] Validating input... ✓
[adi_s] Research Agent: running...
[adi_s] Research Agent: complete ✓
[adi_s] Presentation Agent: running...
[adi_s] Presentation Agent: complete ✓ (series tier)
[adi_s] Content Agent: running...
[adi_s] Content Agent: complete ✓
[adi_s] QA Agent: checking...
[adi_s] QA Agent: pass ✓ (1 warning)
[adi_s] Generating preview... ✓
[adi_s] Run complete. Outputs saved to ./outputs/elena-voss/run_20260507_175400_a3f1/
```

**What gets saved:** see [What you get out of a run](#what-you-get-out-of-a-run) below.

**Exit codes:**
- `0` — success
- `1` — input validation failed
- `2` — QA blocked (system rejected its own output; fix and re-run)
- `3` — system error during the run (rare)

### 3. `adi_s push <output_dir>`

**What it does:** reads the saved Shopify payloads from a `run` output and creates the actual Shopify draft products via API. **This is the only command that touches Shopify.**

**Example:**
```
adi_s push ./outputs/elena-voss/run_20260507_175400_a3f1/
```

**Why is `push` separate?** Because every `run` is safe by default — you can review the locally generated content before any external system changes. If you don't trust a run, just don't push it.

**Retry-friendly:** if `push` fails partway through (e.g., Shopify rate-limit, transient network error), the local payloads are intact. Just re-run `push` against the same output directory.

**Exit codes:**
- `0` — all products created
- `3` — push failure (with details on which products failed and why)

---

## How to prepare an input directory

```
artists/
  elena-voss/                          # one folder per artist; folder name = slug
    artist.yaml                        # (TBD format — Decision 3) artist metadata
    notes.md                           # (optional) free-form notes for the Research Agent
    products/
      tidal-shift-no-3/                # one folder per product; folder name = product slug
        product.yaml                   # (TBD format) name, price, mode, dimensions, etc.
        images/
          01-front.jpg                 # ordered numerically; first becomes primary image
          02-detail.jpg
          03-context.jpg
      iron-bloom/
        product.yaml
        images/
          01-front.jpg
          02-detail.jpg
```

**Required for every product:**
- At least one image (readable JPEG/PNG).
- A purchase mode: `priced` or `contact_for_price`.

**Required if `priced`:**
- A price.

**Optional everywhere:** dimensions, material, edition info. The system will write around missing facts rather than invent them.

> **Important:** the system NEVER infers which images belong to which product. The folder structure is the truth. If you put images in the wrong product folder, they'll be on the wrong product.

The exact file format (`yaml` vs `toml` vs `json`) and field names are decided in Decision 3 of the architecture.

---

## What you get out of a run

After a successful `run`, you'll find a folder like:

```
outputs/elena-voss/run_20260507_175400_a3f1/
  manifest.json           # what happened during the run (timestamps, models, status)
  research_report.json    # what the Research Agent found
  content_package.json    # all the generated copy
  qa_report.json          # what QA checked and any issues found
  presentation_brief.json # UX/UI spec for guzmmelier-site (structured)
  presentation-brief.md     # PASTE THIS into Cursor on guzmmelier-site staging
  shopify_payloads.json   # the exact Shopify draft data (used by push)
  preview.html            # OPEN THIS in your browser to review before push
  run_log.md              # human-readable timeline of the run
```

**For day-to-day use, open:**

1. **`presentation-brief.md`** — paste into Cursor on `guzmmelier-site` (`staging`) for layout work.
2. **`preview.html`** — double-click in your browser. Review copy direction.
3. **`qa_report.json`** — only if QA flagged warnings or blocked the run.

The rest are intermediate artifacts the system needs but you usually won't read.

### After a successful run

1. Open `presentation-brief.md` — implement site layout on `guzmmelier-site` `staging` (or defer if generic template is enough for launch).
2. Open `preview.html`. Approve the content direction.
3. Run `adi_s push <run-dir>` to create the Shopify drafts.
4. Publish products/collections to **Guzmmelier Headless** (see `scripts/publish-artist-headless.mjs`).
5. Review on **staging.guzmmelier.com** — merge site code to `main` when approved.

---

## What can go wrong, and how to recover

### "Validation failed" (exit code 1)

The CLI tells you exactly what's missing:
```
✗ Validation failed:
   Product "iron-bloom": missing purchase mode
   Product "tidal-shift-no-3": no readable images found
```

**Recovery:** fix the input directory and re-run `validate`. Then `run`.

### "QA blocked" (exit code 2)

The system rejected its own output. The CLI shows the issues:
```
✗ QA blocked:
   generatedCopy.products[1].description: generic — could describe any abstract painting
   generatedCopy.artistStory: contains banned phrase "explores the boundaries of"
   Re-run with additional guidance, or refine input notes.
```

**Recovery:** two options:
- Add notes to `notes.md` clarifying what's specific about these pieces, then re-run.
- Just re-run — the QA report becomes context for the next Content Agent attempt.

### "Push failed" (exit code 3)

The CLI tells you which products were created and which failed:
```
✗ Push failed:
   tidal-shift-no-3: created (Shopify ID 12345)
   iron-bloom: failed — Shopify API rate limit
   first-light: failed — Shopify API rate limit
   Payloads preserved at outputs/elena-voss/run_.../shopify_payloads.json
   Re-run push to retry.
```

**Recovery:** wait a minute and re-run `push` against the same output directory. Already-created products are detected and skipped — only the failed ones are retried.

### Run interrupted (Ctrl+C, crash, power loss)

Everything that completed is still on disk. The `manifest.json` shows where it stopped. Just start a fresh `run` — old runs stay around for inspection.

### Retrying after a failure (re-run, don't resume)

There is **no per-step resume** (`--resume-from`). By design, retrying = **re-running the whole pipeline**: `adi_s run` is fast and inexpensive, run directories are append-only, and a re-run never modifies or corrupts a prior run's artifacts. If a step fails (QA blocked, sparse data, transient API error), add any extra context to your input and run `adi_s run` again — you get a fresh, clean run directory each time. (Decision AR35: per-step retry deferred; whole-run re-run is the supported path.)

### Sparse artist data

If the artist has minimal online presence (new artist, IG-only), the Research Agent will flag low confidence:
```
[adi_s] Research Agent: complete ✓ (low confidence)
   Reason: Limited public artist data. Story will lean on visual style + your notes.
```

**Your options:**
- Accept and continue — the Content Agent will write around missing facts (no fabrication).
- Add more context to `notes.md` and re-run — better story.

The system **never invents** biography, exhibitions, awards, materials, dimensions, edition counts, or prices.

---

## The `run` / `push` split — and why it's safe

`run` produces files only. Nothing reaches Shopify. Nothing publishes anywhere. You can `run` 100 times and your store is unchanged.

`push` is the **only** command that talks to Shopify. It reads from a saved run directory.

This means:
- **Testing is free.** Run, inspect outputs, throw them away. No cleanup needed.
- **Push is retryable.** If Shopify hiccups, just re-run `push`. No AI tokens re-spent.
- **Mistakes are caught early.** You always see preview/payloads before anything goes live.

---

## Visual direction override

After a run, if you don't like the page direction the Research Agent recommended, you can override it without re-running the whole pipeline.

_(Exact mechanism — flag, file, or interactive — is decided in Decision 5. The architecture guarantees: only `preview.html` regenerates. Research, Content, QA, and Shopify payloads are unchanged. No AI tokens spent.)_

---

## File locations & naming

| Where | Purpose |
|---|---|
| `./outputs/<artist-slug>/run_<id>/` | Default location for run outputs. Configurable. |
| `<run dir>/manifest.json` | Always-up-to-date status of that run. |
| `<run dir>/run_log.md` | Human-readable log of what happened, line by line. |
| `.env` | API keys (Shopify, OpenAI). Never committed to git. |
| _(TBD — Decision 3)_ | Brand rules file (gallery voice, banned phrases). |
| _(TBD — Decision 3)_ | Config file (Shopify store domain, default vendor, paths). |

**Run directories are append-only.** The system never modifies or deletes a previous run. Old runs accumulate; manual cleanup or `adi_s clean` (deferred to MS1b) handles disk pressure later.

---

## What's still being decided

The architecture is in progress. These items affect what you'll see/do but are not yet locked:

- **Brand rules** — the document defining "premium gallery voice," banned phrases, tone capabilities. _(You will be heavily involved in writing this. It is the single biggest determinant of how often QA approves vs. rejects.)_
- **Input file format** — whether the per-artist and per-product metadata files are YAML, TOML, or something else.
- **Per-agent model choices** — whether QA uses a cheaper model than Content, etc.
- **Logging detail level** — what `run_log.md` actually contains line-by-line.

---

## A note from the architect

This system is **opinionated about facts**. It will refuse to invent things. If your input is sparse, it tells you. If a product description starts sounding generic, QA blocks it. The point is to be a partner you can trust to never embarrass the brand by making things up.

It is **also opinionated about safety**. Every step is local until you explicitly push. You can experiment freely.

You are the approver. Trust your eye. The system handles the assembly.
