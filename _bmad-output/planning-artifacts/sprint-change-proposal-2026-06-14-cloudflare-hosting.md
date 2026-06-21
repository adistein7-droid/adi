# Sprint Change Proposal — Cloudflare Pages hosting pivot

**Date:** 2026-06-14  
**Author:** Correct Course (operator + agent)  
**Status:** Approved — supersedes Hostinger deploy acceptance criteria in Epic 10  

---

## Summary

Replace **Hostinger static hosting + FTP deploy** with **Cloudflare Pages + Git push** for `guzmmelier-site`. adi_s CLI scope unchanged. Lovable scaffold exported to Git earlier (2026-06); subscription cancelled — no Lovable prompts.

---

## What triggered this

1. GitHub Actions → Hostinger FTPS **failed consistently** (Cloudflare-proxied domain, port 21 unreachable from GitHub runners).
2. Staging subdomain experiment confirmed: build succeeds, FTP never connects — **not a path/secret tuning problem**.
3. Cloudflare migration doc already written; operator asked to stop Hostinger attempts and polish architecture docs.

---

## Decision

| Before (Epic 10.3) | After |
|--------------------|-------|
| Upload `dist/` to Hostinger `public_html` | Cloudflare Pages builds from GitHub |
| GitHub Actions FTP deploy | `git push` → auto-build (deprecated FTP workflows) |
| Single production URL | **`staging` branch** preview + **`main`** production |
| Lovable for site edits | **Cursor** on `guzmmelier-site` — base code was Lovable scaffold, exported to cut costs |

---

## Epic 10 — revised acceptance criteria

### 10.1 Site wired to Storefront API — **DONE**

### 10.2 Site in Git, builds locally — **DONE** (`adistein7-droid/guzmmelier`)

### 10.3 Deploy — **DONE** (2026-06-14)

- [x] Cloudflare Pages project connected to GitHub repo
- [x] Production: `main` → `guzmmelier.com`
- [x] Preview: `staging` → `staging.guzmmelier.com` (CNAME → `staging.guzmmelier.pages.dev`, proxied)
- [x] Env vars: `VITE_SHOPIFY_*`; staging banner via hostname + optional `VITE_APP_ENV=staging`
- [x] Hostinger GitHub workflows removed; `cloudflare-pages.yml` manual-only
- [ ] Hostinger web hosting cancelled after cutover
- [x] Lovable subscription cancelled (site on Git; no Lovable prompts)

### 10.4 Go-live verify — **UNCHANGED** (routes, inquire, artist pages)

---

## Artifacts updated

- `docs/platform-architecture.md` (new canonical)
- `docs/headless-shopify-architecture.md` (D2 → Cloudflare)
- `docs/user-guide.md`, `AGENTS.md`, `README.md`
- `docs/hostinger-auto-deploy.md` (deprecated banner)
- `guzmmelier-site/README.md`

---

## Non-goals

- No change to adi_s pipeline, Jun, or Shopify Admin integration
- No migration of Supabase/Lovable Cloud backend in this pivot

---

*BMAD Correct Course — append to sprint history*
