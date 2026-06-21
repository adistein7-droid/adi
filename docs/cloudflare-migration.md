# Move guzmmelier.com to Cloudflare Pages (zero-upload deploys)

> **Context:** Full platform map in **`docs/platform-architecture.md`** (site origin: Lovable scaffold → Git export → Cursor + Cloudflare).

**Goal:** Push code to GitHub → site rebuilds and goes live automatically. No Hostinger File Manager, no FTP, no zip uploads.

**What stays the same:** Shopify (products, checkout, homepage curation). The site still reads live data from Shopify — only *code* changes need a deploy.

**What moves:** Website hosting + DNS (and optionally domain registration).

**Time:** ~30–45 minutes active work, then DNS propagation (up to 24h, often under 1h).

---

## Architecture after migration

```
GitHub (guzmmelier-site)
    │  push to main
    ▼
Cloudflare Pages  →  builds dist/  →  guzmmelier.com
    │
Shopify Storefront API  ←  products, artists, checkout (unchanged)
```

---

## Part 1 — Cloudflare account + Pages project (~15 min)

### 1. Create a Cloudflare account

1. Go to [https://dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up)
2. Verify your email

### 2. Connect GitHub and create the Pages project

**Option A — Dashboard (Connect to Git):**

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**
2. Authorize GitHub → select repo **`adistein7-droid/guzmmelier`**
3. **Project name:** `guzmmelier` (or any name)
4. **Production branch:** `main`

**Option B — GitHub Actions (recommended for agents):**  
Workflow **`.github/workflows/cloudflare-pages.yml`** deploys on push. One-time secrets: **`docs/cloudflare-github-action-setup.md`**. No dashboard Git OAuth required for first deploy.
### 3. Build settings

| Setting | Value |
|---------|--------|
| Framework preset | Vite |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | *(leave empty)* |

### 4. Environment variables (required)

Click **Environment variables** → add for **Production** (and Preview if you want):

| Name | Value |
|------|--------|
| `VITE_SHOPIFY_STORE_DOMAIN` | `guzmmelier.myshopify.com` |
| `VITE_SHOPIFY_STOREFRONT_TOKEN` | *(your Storefront API token — same as in local `.env`)* |
| `NODE_VERSION` | `20` |

Optional (only if you use Supabase auth on the site):

| Name | Value |
|------|--------|
| `VITE_SUPABASE_URL` | *(from guzmmelier-site `.env`)* |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | *(from guzmmelier-site `.env`)* |

### 5. Deploy

Click **Save and Deploy**. First build takes ~2–3 minutes.

When it succeeds you get a URL like **`https://guzmmelier.pages.dev`**. Open it and confirm:

- Homepage says **“Singular works, story-driven”**
- Featured works show real product images
- `/artists/itzik-mevorah` loads

SPA deep links work via `public/_redirects` (already in the repo).

---

## Staging before production

Use a **`staging` branch** and **staging.guzmmelier.com** to preview code changes before merging to `main`. Full setup: **`docs/staging-site.md`**.

On Cloudflare Pages:

1. **Production branch:** `main` → `guzmmelier.com`
2. **Preview deployments:** enabled for all branches (default)
3. **Custom domain for staging:** Workers & Pages → project → **Custom domains** → add `staging.guzmmelier.com` → assign to **`staging`** branch
4. **Preview env vars:** same `VITE_SHOPIFY_*` as production; add `VITE_APP_ENV=staging` for the amber staging banner

Every PR also gets a unique `*.pages.dev` URL for one-off reviews.

---

## Part 2 — Point guzmmelier.com at Cloudflare (~15 min)

You have two choices for the domain. **Option A is faster** (same day). **Option B** is cleaner long-term (transfer takes ~5–7 days).

### Option A — Keep domain at Hostinger, move DNS to Cloudflare (recommended first)

Domain registration stays at Hostinger. Cloudflare only manages DNS + hosts the site.

1. Cloudflare dashboard → **Add a site** → enter **`guzmmelier.com`**
2. Select **Free** plan
3. Cloudflare scans existing DNS records — review and keep any you need (especially **email MX** records if you use Hostinger email)
4. Cloudflare shows two nameservers, e.g.:
   - `ada.ns.cloudflare.com`
   - `bob.ns.cloudflare.com`
5. **Hostinger hPanel** → **Domains** → **guzmmelier.com** → **DNS / Nameservers**
6. Change from Hostinger nameservers to Cloudflare’s two nameservers
7. Save. Propagation can take 15 minutes to 24 hours.

Back in Cloudflare:

8. **Workers & Pages** → your **guzmmelier** project → **Custom domains** → **Set up a custom domain**
9. Add **`guzmmelier.com`** and **`www.guzmmelier.com`**
10. Cloudflare creates the DNS records automatically (if the zone is on Cloudflare)

When nameservers propagate, **guzmmelier.com** serves from Cloudflare Pages with free SSL.

### Option B — Transfer domain registration to Cloudflare (optional, later)

Cheaper renewals (~$10/yr for `.com`), everything in one place.

1. **Hostinger:** unlock domain, disable privacy if needed, copy **auth/EPP code**
2. **Cloudflare** → **Domain Registration** → **Transfer** → enter `guzmmelier.com` + auth code
3. Wait for transfer (typically 5–7 days). Site can already run on Option A during the wait.

---

## Part 3 — Verify and cut over

### Checklist before canceling Hostinger hosting

- [ ] `https://guzmmelier.com` loads the new site (not old “Curating Unique Stories” page)
- [ ] `https://guzmmelier.com/artists/itzik-mevorah` works (no 404)
- [ ] Store / product pages load
- [ ] SSL padlock shows valid certificate
- [ ] Test one checkout or inquire link

### What to cancel on Hostinger

After Cloudflare is live for 24–48 hours:

- **Web hosting** (Single plan) — you no longer need `public_html`
- **Keep** domain registration until you transfer to Cloudflare (Option B), or keep forever at Hostinger if you only moved DNS (Option A)

Do **not** cancel domain registration until the site works on Cloudflare.

---

## Part 4 — Daily workflow (automatic forever)

### Code or design changes

```powershell
# In guzmmelier-site — edit files, then:
git add .
git commit -m "Describe change"
git push origin main
```

Cloudflare Pages rebuilds in ~2 minutes. No upload step.

Or from adi-main (Shopify + optional local build check):

```powershell
cd c:\PlayGround\adi-main\adi-main
npm run site:publish -- --skip-deploy
# Then commit/push guzmmelier-site if you changed site code
```

### Shopify-only changes (products, homepage mix, portrait)

```powershell
cd c:\PlayGround\adi-main\adi-main
node --env-file=.env --import tsx scripts/set-homepage-curation.mjs --apply
# or upload-site-assets.mjs, push products, etc.
```

**No deploy needed** — the live site reads from Shopify on every visit.

---

## Part 5 — What the agent (Cursor) can do after this

| Task | Automatic? |
|------|------------|
| Change React pages / styling | ✅ Push to GitHub → Cloudflare deploys |
| Update Shopify products / curation | ✅ Admin API — live immediately |
| Fix collections / homepage mix | ✅ Scripts in adi-main — no deploy |
| Deploy | ✅ **Fully automatic** — no FTP, no File Manager |

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Build fails on Cloudflare | Check **Deployments** tab → build log. Usually missing `VITE_SHOPIFY_*` env vars. |
| Site loads but no products | Storefront token wrong or missing in Pages env vars. |
| 404 on `/artists/...` | Ensure `public/_redirects` is in repo and deployed (SPA fallback). |
| Old site still shows | DNS cache — wait or hard refresh; confirm nameservers point to Cloudflare. |
| Email stops working | Re-add MX records in Cloudflare DNS (copy from Hostinger before switching NS). |

---

## Files in this repo for Cloudflare

| File | Purpose |
|------|---------|
| `public/_redirects` | SPA routing (`/* → index.html`) |
| `.github/workflows/deploy-hostinger.yml` | Legacy — disable or delete after migration |

---

## Quick reference

| Service | Role after migration |
|---------|----------------------|
| **Cloudflare Pages** | Hosts the React site, auto-build from Git |
| **Cloudflare DNS** | Points guzmmelier.com → Pages |
| **Shopify** | Products, checkout, metafields, images |
| **adi-main** | Content engine, Jun, Shopify push scripts |
| **Hostinger** | Cancel web hosting; optional domain registrar only |

---

*Last updated: June 2026 — M1 sell milestone*
