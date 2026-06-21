# Staging site — preview changes before production

**Goal:** Edit on **`staging`** branch → review on Cloudflare Pages → merge to **`main`** when ready.

> **Do not use Hostinger FTP for staging.** GitHub → Hostinger FTP is broken (Cloudflare + port 21). Use **Cloudflare Pages** — see `docs/cloudflare-migration.md`.

**Shopify data is shared** — staging and production read the same live catalog. Only **site code/design** differs until you merge.

---

## Architecture (current — Cloudflare Pages)

```
staging branch  →  Cloudflare Pages preview  →  staging.guzmmelier.com (or *.pages.dev)
main branch     →  Cloudflare Pages production →  guzmmelier.com
```

Legacy Hostinger FTP workflows in `.github/workflows/deploy-*-hostinger.yml` are **deprecated** — do not run or debug them.

---

## One-time setup — Cloudflare Pages (~30 min)

Follow **`docs/cloudflare-migration.md`**, then:

1. **Cloudflare Pages** → connect GitHub repo `adistein7-droid/guzmmelier`
2. **Production branch:** `main` → custom domain `guzmmelier.com`
3. **Preview branch:** enable previews; assign `staging.guzmmelier.com` to **`staging`** branch (or use `*.pages.dev` until DNS is ready)
4. **Environment variables** (Production + Preview):
   - `VITE_SHOPIFY_STORE_DOMAIN`
   - `VITE_SHOPIFY_STOREFRONT_TOKEN`
   - `VITE_APP_ENV=staging` (Preview only — shows amber banner)
   - `NODE_VERSION=20`
5. Push `staging` branch → open preview URL → confirm amber bar

**Cancel Hostinger web hosting** after Cloudflare serves both URLs. Keep domain at Hostinger or transfer to Cloudflare later.

### ~~Hostinger FTP~~ (deprecated — do not use)

<details>
<summary>Legacy Hostinger FTP notes (ignore unless rolling back)</summary>

GitHub Actions cannot FTP to Hostinger when the domain is Cloudflare-proxied. Do not debug FTP secrets or Hostinger subdomains for deploys.

</details>

---

## Daily workflow

### Try a change

```powershell
cd c:\PlayGround\guzmmelier-site
git checkout staging
# edit files in Cursor…
git add .
git commit -m "Describe change"
git push origin staging
```

Cloudflare Pages rebuilds in ~2 minutes. Hard refresh staging.guzmmelier.com.

### Ship to production

When staging looks good:

```powershell
git checkout main
git pull
git merge staging
git push origin main
```

That triggers **Cloudflare Pages** rebuild → live **guzmmelier.com** (~2 min).

Keep `staging` in sync after a release:

```powershell
git checkout staging
git merge main
git push origin staging
```

---

## Cloudflare Pages (canonical — see above)

The section below duplicates `docs/cloudflare-migration.md`; use that for one-time setup.

| Branch | URL |
|--------|-----|
| `main` | `guzmmelier.com` (production) |
| `staging` | `staging.guzmmelier.com` or `*.pages.dev` |
| Any PR | Automatic preview URL |

Set **Preview** env: `VITE_SHOPIFY_*` + `VITE_APP_ENV=staging`.

Cancel Hostinger web hosting after cutover.

---

## Local preview (fastest, no deploy)

```powershell
cd c:\PlayGround\guzmmelier-site
npm install
npm run dev
```

Opens **http://localhost:8080** with live Shopify data from your local `.env`. Use for quick UI checks; use **staging.guzmmelier.com** for “real” hosting parity before merge.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Staging URL 404 / old content | Hard refresh; confirm push was to **`staging`** branch |
| No amber banner | Set `VITE_APP_ENV=staging` in Cloudflare **Preview** env vars |
| Products missing on staging | Same Storefront token as production; check Cloudflare env vars |
| Build fails on Cloudflare | Check build log; usually missing `VITE_SHOPIFY_*` |

---

*Last updated: 2026-06-14 — Cloudflare Pages canonical*
