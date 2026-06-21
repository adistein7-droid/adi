# Sprint session — Staging & Cloudflare complete

**Date:** 2026-06-14  
**Author:** Operator + Cursor agent  
**BMAD:** Correct Course follow-up + architecture audit  

---

## What we accomplished today

### Hosting & staging (Epic 10.3)

- Abandoned Hostinger FTP permanently — GitHub Actions could never connect (Cloudflare proxy + port 21).
- Cloudflare Pages is **primary deploy path** — dashboard Git integration, green on `main` and `staging`.
- **`staging.guzmmelier.com`** wired: custom domain + CNAME retarget to `staging.guzmmelier.pages.dev` (proxied).
- **Staging preview banner** fixed — hostname detection in `StagingBanner.tsx` (not only `VITE_APP_ENV`).
- **Hostinger workflows deleted** from guzmmelier-site (`deploy-hostinger.yml`, `deploy-staging-hostinger.yml`).
- **GitHub Action** `cloudflare-pages.yml` → manual-only (`workflow_dispatch`) until API token secrets added.
- **`docs/platform-architecture.md`** committed in **both** repos (canonical source of truth).
- **Branch workflow** documented: all site edits on `staging` → review → merge to `main` for production.

### Security (adi-main)

- FTPS-by-default in legacy deploy script; env redaction extended; HTML sanitization on Shopify writes.
- Webhook HMAC validation on order webhook (Supabase edge function).

### Verification

- Staging banner on homepage + `/artists/itzik-mevorah`; production clean.
- SPA deep links work on staging and production.

---

## Architecture audit — current state

| Layer | Status | Notes |
|-------|--------|-------|
| adi_s CLI (Epics 1–9) | ✅ Done | validate → run → push → enhance |
| Shopify Storefront read | ✅ Done | `getArtists()`, `getArtist()`, products |
| Site UI multi-artist | ⚠️ Gap | Itzik-hardcoded; new artists need Epic 10.5 |
| Cloudflare staging | ✅ Done | `staging.guzmmelier.com` |
| Cloudflare production | ✅ Mostly | `guzmmelier.com` on Cloudflare; DNS cutover complete |
| Jun assistant (Epic 15) | 🔄 Partial | brief/faq/flags done; intake/backlog |
| Reconcile (Epic 11) | 📋 Backlog | One-off scripts only |
| Autonomy MS2 (Epic 13) | 📋 Backlog | Folder watch, scheduled enhance |

### Security posture

| Control | Status |
|---------|--------|
| No dotenv; ConfigError without values | ✅ |
| Log redaction (`getRedactionList`) | ✅ |
| HTML sanitize on Shopify **write** | ✅ |
| Draft-only push (no auto-publish) | ✅ |
| Public Storefront token only in client | ✅ (by design) |
| Admin routes auth-gated | ⚠️ Verify in prod |
| Legacy `deploy-hostinger.mjs` footgun | ⚠️ Deprecated but present |
| Certificate handle sync (Epic 14) | 📋 Backlog |

---

## Tomorrow — pilot second artist

**Operator prep (~2 days for patches/photos):**

1. Create `inputs/<artist-slug>/` with `artist.yaml`, `collection_image.jpg`, `products/*/`.
2. `adi_s validate inputs/<artist-slug>/`
3. `adi_s run inputs/<artist-slug>/` → review `preview.html`
4. `adi_s push outputs/<artist-slug>/run_*/` → publish in Shopify Admin

**Agent work (staging branch):**

1. Epic **10.5** — generalize `ArtistDetail.tsx`, `Artists.tsx` to use `getArtist()` + Shopify metafields (remove Itzik-only gate).
2. Deploy to **staging.guzmmelier.com** → operator reviews.
3. Merge to `main` only after approval.

**Expected outcome:** New artist visible at `/artists/<handle>` on staging; products on `/store` immediately after Shopify publish (no redeploy for catalog-only).

---

## Remaining operator items

- [ ] Optional: `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` GitHub secrets
- [ ] Cancel Hostinger web hosting
- [x] Lovable subscription cancelled — site exported to Git; edits in Cursor (see `docs/platform-architecture.md`)
- [ ] Epic 10.4 go-live verification (checkout, inquire, ≥22 products)

---

*BMAD session artifact — append to sprint history*
