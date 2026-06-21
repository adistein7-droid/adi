# Artist onboarding playbook

Canonical process for adding a new artist and their products to **adi_s → Shopify → guzmmelier-site**. Gil Ezra (June 2026) is the reference run; reuse this checklist for every future artist.

**Quick start**

```bash
cp config/artists/_template.yaml config/artists/<handle>.yaml
# edit the yaml, then:
adi_s validate inputs/<handle>/
adi_s run inputs/<handle>/
adi_s push outputs/<handle>/run_*/
node --env-file=.env scripts/onboard-artist.mjs <handle> --apply
```

---

## Phase 0 — Before you start

| Item | Where |
|------|--------|
| Artist handle (kebab-case) | e.g. `gil-ezra` — becomes Shopify root collection |
| Series names (if any) | e.g. SHE, SOLO — each gets `{handle}-{series-key}` collection |
| Pricing model | `priced` (set amount) or `contact_for_price` |
| Page tier | A generic · B series tabs · C bespoke (see `config/design-system.yaml`) |
| Source images | `inputs/<handle>/` — hero per product folder |

Copy **`config/artists/_template.yaml`** → **`config/artists/<handle>.yaml`** and fill every section before push.

---

## Phase 1 — adi_s pipeline (catalog generation)

```bash
adi_s validate inputs/<handle>/
adi_s run inputs/<handle>/          # Research → Presentation → Content → QA
adi_s push outputs/<handle>/run_*/  # Creates Shopify drafts + collections
```

**Product folder naming** (when artist has series):

```
01-she-023/
02-she-022/
06-solo-08/
```

Pattern: `{index}-{series-key}-{id}/` — this slug drives series tagging via `slugSeriesPattern` in artist config.

**Outputs to keep**

| Artifact | Use |
|----------|-----|
| `push_log.json` | Maps slugs → Shopify product IDs (image fix scripts) |
| `presentation-brief.md` | Site UX spec for Tier B/C pages |
| `preview.html` | Local copy review before live |

---

## Phase 2 — Shopify post-push (automated)

Run the orchestrator (dry-run first):

```bash
node --env-file=.env scripts/onboard-artist.mjs <handle>        # dry-run
node --env-file=.env scripts/onboard-artist.mjs <handle> --apply # execute
```

This runs, in order:

| Step | Script | What it does |
|------|--------|--------------|
| Series tags | `tag-artist-series.mjs` | Sets `series:*` tags + `adi_s.series` + `adi_s.collection_series` metafields |
| Publish | `publish-artist-headless.mjs --storefront-visible` | Activates products; publishes collections + products to Headless, Online Store, Lovable |
| Verify | `verify-artist.mjs` | Images, price, Headless publish, series tags |

**Individual scripts** (when you need one step only):

```bash
node --env-file=.env scripts/tag-artist-series.mjs gil-ezra --apply
node --env-file=.env scripts/publish-artist-headless.mjs gil-ezra --apply --storefront-visible
node --env-file=.env scripts/verify-artist.mjs gil-ezra
```

---

## Phase 3 — Image fixes (when Shopify rejects uploads)

Oversized originals (~10k px wide) fail Shopify media processing.

| Setting | Default | Config key |
|---------|---------|------------|
| Max width | 2400 px | `images.maxWidth` in artist yaml |
| JPEG quality | 85 | `images.jpegQuality` |

Gil reference script (artist-specific, uses `push_log.json`):

```bash
node --env-file=.env --import tsx scripts/fix-gil-ezra-shopify.mjs --apply
```

For the next artist: copy `fix-gil-ezra-shopify.mjs` → `fix-<handle>-shopify.mjs` or generalize using the same pattern + push_log path. Then re-run publish + verify.

---

## Phase 4 — Site integration (`guzmmelier-site`, **staging** branch)

Shopify data is live on both URLs immediately. **Site code** must be updated separately.

### Always (every artist)

**`src/lib/shopify/constants.ts`**

- Add `COLLECTION_HANDLES` entries (root + series)
- Add `STORE_CATALOG` row: `{ handle, label, series: [...] }`
- Add to `GALLERY_ARTIST_HANDLES` if artist appears in `/artists`
- Add `ARTIST_EYEBROW_LABELS` and `ARTIST_SOCIAL_FALLBACKS` as needed

Each series needs `SeriesDef`: `handle`, `label`, `tagMatchers` (must include `series:<key>` and human tag from config).

### Tier A — generic page

No extra page file. Artist appears via Shopify collection + `ArtistDetailGeneric`.

### Tier B — series tabs

Add to `SERIES_PAGE_ARTISTS` in constants, or use shared `ArtistDetailSeries` routing in `ArtistDetail.tsx`.

### Tier C — bespoke page (Gil, Itzik)

1. Create `src/pages/ArtistDetail<Name>.tsx` (use `ScrollSection`, narrative sections — see Gil/Itzik)
2. Route in `ArtistDetail.tsx`: `if (handle === '<handle>') return <ArtistDetail... />`
3. Add `referencePages` entry in **`adi-main/config/design-system.yaml`**
4. Optional: homepage band in `Home.tsx`

### Store filters

`Store.tsx` reads `STORE_CATALOG` — row 1 = artists, row 2 = series when artist selected. No Store change needed if constants are correct.

### Deploy site

```bash
cd guzmmelier-site
git checkout staging
npm run build
git commit -am "Add <Artist Name> to store catalog"
git push origin staging
```

Review **https://staging.guzmmelier.com** → merge `staging` → `main` when Adi approves.

---

## Phase 5 — Verification checklist

### Shopify (`verify-artist.mjs`)

- [ ] All products ACTIVE, published to Headless
- [ ] Hero image on every product (not FAILED media)
- [ ] Price / purchase_mode correct
- [ ] Series tags + metafields (if multi-series)
- [ ] Root + series collections exist

### Storefront metafields (Shopify Admin)

Ensure these are **Storefront API visible** (Settings → Custom data → Products):

- `adi_s.product_slug`
- `adi_s.series`
- `adi_s.collection_series`
- `adi_s.purchase_mode`

### Site (browser)

- [ ] `/artists/<handle>` — page renders, works load
- [ ] `/store` — artist tab + series pills filter correctly
- [ ] Cards show artist + series label
- [ ] PDP add-to-cart / inquire works

---

## Reference: Gil Ezra

| Item | Value |
|------|--------|
| Config | `config/artists/gil-ezra.yaml` |
| Inputs | `inputs/gil-ezra/` |
| Series | SHE, SOLO, INTIMACY, THOUGHTS |
| Tier | C → `ArtistDetailGilEzra.tsx` |
| Price | ₪1,250 ILS, `purchase_mode: priced` |

---

## File map (adi-main core)

```
config/artists/
  _template.yaml      ← copy for new artist
  gil-ezra.yaml       ← reference config
scripts/
  onboard-artist.mjs  ← run after adi_s push
  tag-artist-series.mjs
  verify-artist.mjs
  publish-artist-headless.mjs
  lib/
    shopify-admin.mjs
    load-artist-config.mjs
    tag-series.mjs
docs/
  artist-onboarding-playbook.md   ← this file
config/
  design-system.yaml              ← page tier + reference pages
```

---

## Lessons from Gil (don’t repeat)

1. **Resize before upload** — check image width in `verify-artist`; fix before publish if > ~4000 px.
2. **Series labels in three places** — Shopify tags, metafields, and `constants.ts` tagMatchers must match.
3. **Storefront visibility** — Headless alone is not enough for the current Storefront token; use `--storefront-visible`.
4. **Staging first** — never merge site UI to `main` until Adi reviews staging.
5. **Cloudflare deploy lag** — after `git push staging`, wait for Pages build or trigger manually in dashboard.

---

*Last updated: 2026-06-15 — Gil Ezra pilot codified*
