# adi_s → Headless Shopify → Static Site — Architecture Spec

**Status:** Accepted — implemented through Epic 9; Epics 10–14 extend operator and site layers. Approved via Correct Course 2026-06-11.
**Audience:** Adi (operator) + implementers.
**Purpose:** Define the end-to-end architecture that turns `adi_s` into the content engine for a
**headless Shopify** gallery store whose front-end is a **static site on Cloudflare Pages** — with
no Lovable runtime dependency.

---

## 1. Goals & non-goals

### Goals
1. **One source of truth = Shopify.** Products, prices, inventory, collections, and checkout live in
   Shopify. The site reads them live via the **Storefront API**.
2. **Cheap, agent-driven hosting.** The site is a static Vite/React build (`dist/`) deployed via
   **Cloudflare Pages** on `git push`. No FTP, no File Manager, no monthly server cost.
3. **Add a new artist effectively.** Drop a folder (artist.yaml + one folder per product with
   material / price / size / image) → agents write pro, on-brand copy → push to Shopify.
4. **Improve existing listings.** Point the agent at products already in Shopify; it rewrites
   descriptions/SEO in the artist's voice (preview-first, original backed up).

### Non-goals (for this phase)
- No custom checkout/payment code — Shopify hosts checkout.
- No CMS beyond Shopify (collections + metafields are the CMS).
- No server-side rendering — static SPA reading Storefront API client-side is sufficient.

---

## 2. Locked decisions

| # | Decision | Choice |
|---|---|---|
| D1 | Product data source for the site | **Headless Shopify** — site reads live via Storefront API; checkout = Shopify |
| D2 | Hosting | **Cloudflare Pages** (GitHub → auto-build `dist/`). *Supersedes Hostinger — see `docs/platform-architecture.md`.* |
| D3 | Write mode for agents | **Draft-first** — create/update as DRAFT; operator reviews & publishes in Shopify |
| D4 | Improve-existing scope | **All products in the store**, **preview-first** (show diff before writing; original backed up) |
| D5 | Site scaffold origin | **Lovable once** → exported to Git; day-to-day edits in Cursor on `guzmmelier-site` |

---

## 3. Architecture overview

```mermaid
flowchart LR
  subgraph Local["adi_s (operator's machine)"]
    IN["inputs/&lt;artist&gt;/\nartist.yaml + product folders + images"]
    RUN["adi_s run\n(Research → Content → QA → Executor)"]
    PUSH["adi_s push\n(Admin API, DRAFT)"]
    ENH["adi_s enhance\n(read existing → improve → preview → update DRAFT)"]
    IN --> RUN --> PUSH
    RUN -. content engine .- ENH
  end

  subgraph Shopify["Shopify (source of truth)"]
    COL["Collections = Artists\n(+ series sub-collections)"]
    PRD["Products = Artworks\n(metafields, images, price)"]
    CHK["Hosted Checkout"]
  end

  PUSH -->|Admin API| COL
  PUSH -->|Admin API| PRD
  ENH -->|Admin API productUpdate| PRD

  subgraph Site["Static site (Cloudflare Pages)"]
    SPA["React/Vite SPA (dist/)"]
  end

  PRD -->|Storefront API read| SPA
  COL -->|Storefront API read| SPA
  SPA -->|cart| CHK
```

**Mental model:** `adi_s` fills and grooms Shopify. The site is a thin reader of Shopify. Adding or
improving artists never requires a site code change or redeploy — the data is dynamic.

---

## 4. The data contract (single source of truth)

What `adi_s` **writes** to Shopify is exactly what the site **reads**. Namespace for all custom
metafields: `adi_s`.

### 4.1 Artist = Shopify Collection (handle = artist slug)

| Field | Type | Source | Status |
|---|---|---|---|
| `title` | native | artist name | ✓ exists |
| `descriptionHtml` | native | `generatedCopy.artistStory` | ✓ exists |
| `image` | native | `collection_image.jpg` (artist portrait) | **ADD** (push ignores it today) |
| SEO title/description | native | `generatedCopy.artistSeo` | **ADD** |
| `adi_s.is_artist` | boolean | constant `true` | **ADD** (lets the site separate artist collections from series/other) |
| `adi_s.short_bio` | multi_line_text | `generatedCopy.artistShortBio` | **ADD** |
| `adi_s.social_links` | json | `verifiedFacts.publicSocialLinks` | **ADD** |
| `adi_s.palette` | json | `inferredAnalysis.pageMoodRecommendation.palette` | **ADD** |
| `adi_s.mood_keywords` | json | `…moodKeywords` | **ADD** |
| `adi_s.collector_angle` | multi_line_text | analysis | ✓ exists |

### 4.2 Artwork = Shopify Product (in the artist collection; series → extra collection)

| Field | Type | Source | Status |
|---|---|---|---|
| `title`, `descriptionHtml`, `images`, `price`, `productType`, `vendor`, `tags`, SEO | native | content + founder | ✓ exists |
| `adi_s.product_slug` | text | folder slug (idempotency key) | ✓ exists |
| `adi_s.artist_name` | text | artist | ✓ exists |
| `adi_s.purchase_mode` | text | `priced` / `contact_for_price` | ✓ exists |
| `adi_s.contact_for_price` | boolean | derived | **ADD** (clean site signal for Inquire vs Add-to-Cart) |
| `adi_s.medium` | text | founder `material` | ✓ exists |
| `adi_s.dimensions` | text | founder `dimensions` | ✓ exists |
| `adi_s.edition_info` | text | founder `editionInfo` | ✓ exists |
| `adi_s.collector_angle` | multi_line_text | analysis | ✓ exists |
| `adi_s.original_body` | multi_line_text | previous `descriptionHtml` | **ADD** (backup, written only by `enhance` before overwrite) |

> **Contact-for-price products** keep price `0.00` + tag `contact-for-price` (existing behaviour),
> plus the new `adi_s.contact_for_price=true` metafield so the site reliably hides the buy button.

---

## 5. Site read model (Storefront API)

| Page | Reads |
|---|---|
| Home | Featured products / a hand-picked Shopify collection |
| Artists index | Collections where `adi_s.is_artist=true` → title, image, `short_bio` |
| Artist page | The collection (story, portrait, `social_links`, `palette`, `mood_keywords`) + its products |
| Product page | Product: title, description, images, `price` **or** `contact_for_price` → Add-to-Cart vs Inquire; spec list from `medium`/`dimensions`/`edition_info` |
| Cart / checkout | Storefront Cart API → Shopify hosted checkout URL |

The site uses a **public Storefront access token** (safe to ship in client code). The Admin token
**never** leaves the operator's machine.

---

## 6. Capability A — add new artist + products (extend existing create flow)

Flow stays two commands (safe): `adi_s run <input>` → review preview → `adi_s push <run-dir>`.

**Changes required:**
1. **Executor** (prompt + `ShopifyPayloadsSchema`): emit the new artist collection metafields
   (`short_bio`, `social_links`, `palette`, `mood_keywords`, `is_artist`), artist SEO, and the
   product `contact_for_price` metafield.
2. **Push** (`push-payloads.ts` + `client-impl.ts`):
   - Upload `collection_image.jpg` as the collection image.
   - Register the new metafield definitions.
   - Keep products **DRAFT** (D3). Add a future `--publish` path (deferred; not in first build).
3. No change to the operator's folder convention — it already matches.

---

## 7. Capability B — improve existing Shopify listings (new)

New command: **`adi_s enhance [--all | --collection <handle>] [--apply]`** (default = all, preview).

**Flow:**
1. **Read** existing products from Shopify (Admin API `products` query): title, descriptionHtml,
   images (URLs), price, type, vendor, existing `adi_s.*` metafields, owning collection (artist).
2. **Adapt to the pipeline:** treat existing product + artist data as **verified facts** (the system
   never invents). Feed product **image URLs** to the vision model so copy reflects the actual work.
3. **Generate** improved `description` + SEO (+ optionally fill empty `medium`/`dimensions` only from
   data the operator supplies — never fabricated). Run QA as usual.
4. **Preview-first (D4):** print a per-product before/after diff and write a review file; **no write**
   unless `--apply`.
5. **Apply:** new Admin method `updateProduct` (productUpdate mutation). Before overwriting, copy the
   current `descriptionHtml` into `adi_s.original_body` (one-time backup → reversible). Stays DRAFT
   status unchanged (does not auto-publish).

**New Admin client methods:** `listProducts()`, `getProduct(gid)`, `updateProduct(...)`, and a small
helper to fetch a remote image into bytes for the vision step.

---

## 8. Credentials & config

| Secret | Where | Scope / notes |
|---|---|---|
| Admin API access token | `.env` `SHOPIFY_ADMIN_API_ACCESS_TOKEN` (already wired) | Custom app, scopes: `write_products`, `read_products`, `write_publications`, `read_publications` |
| `SHOPIFY_API_SECRET_KEY`, `SHOPIFY_STORE_DOMAIN` | `.env` | Already wired |
| Storefront API token (public) | Site `.env` (e.g. `VITE_SHOPIFY_STOREFRONT_TOKEN`) | Read-only storefront scope; safe in client bundle |

Setup steps (custom app + storefront token) to be provided as a short checklist when we start Phase 1.

---

## 9. Code change map

| Area | File(s) | Change |
|---|---|---|
| Payload schema | `src/schemas/shopify.ts` | Add artist collection metafields + product `contact_for_price` |
| Executor prompt | `prompts/executor.md` | Emit the new fields |
| Metafield defs | `src/shopify/push-payloads.ts` | Register new defs; upload collection image |
| Admin client | `src/shopify/client.ts`, `client-impl.ts`, `client-memory.ts` | Add `setCollectionImage`, `listProducts`, `getProduct`, `updateProduct`, image fetch |
| Enhance command | `src/cli/commands/enhance.ts` (new) + `main.ts` | New command + wiring |
| Pipeline reuse | `src/pipeline/*` | Adapter to run Content/QA on Shopify-sourced facts |
| Tests | `tests/unit/...` | Cover new payload fields, enhance preview/apply, client methods |
| Docs | `docs/user-guide.md`, `GETTING_STARTED.md` | Document `enhance` + token setup |

---

## 10. Hosting & deploy (Cloudflare Pages)

1. **GitHub** → Cloudflare Pages (`adistein7-droid/guzmmelier`): build `npm run build`, output `dist/`.
2. Site reads Storefront API client-side; set `VITE_SHOPIFY_STOREFRONT_TOKEN` + store domain at build.
3. **`staging` branch** → `staging.guzmmelier.com`; **`main`** → `guzmmelier.com`.
4. SPA fallback: route all paths to `index.html` (Cloudflare handles this).
5. Result: no server, products update live from Shopify; site changes = git commits, not Lovable.

---

## 11. Phased build plan

- **Phase 0 — Setup:** create Shopify custom app (Admin token) + Storefront token; fill `.env`.
- **Phase 1 — Create-flow contract:** Sections 4 & 6. Re-push Itzik → real DRAFT products with full
  artist contract. Review in Shopify, publish.
- **Phase 2 — Enhance:** Section 7. `adi_s enhance` for existing listings (preview → apply, with backup).
- **Phase 3 — Site:** Storefront API wired in `guzmmelier-site`; deploy via Cloudflare Pages (Section 10).

---

## 12. Open questions / risks

- **Storefront publication:** for a headless reader, products must be published to the Storefront /
  Online Store channel when you publish (draft-first means you do this in Shopify; confirm the channel
  is the Online Store vs a dedicated Headless channel).
- **Vision on existing images:** Admin API returns image URLs; confirm the model step can fetch them
  (network) or whether we download first.
- **Empty facts on existing products:** `enhance` will leave `medium`/`dimensions` empty rather than
  guess; operator can supply them via a side file if desired (future).
- **Rate limits:** bulk `enhance --all` should throttle Admin API calls.
- **Certificate / edition backend (external):** If the site uses a separate registry (`/admin/artworks`) and
  `orders/paid` webhooks for edition certificates, the Shopify **`product.handle`** MUST match the registry
  slug exactly. adi_s will set/sync handle from `adi_s.product_slug` on push/update (Epic 14).
