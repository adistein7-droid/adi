# Cloudflare Pages — GitHub Actions setup (~10 min)

Use this path when the Cloudflare dashboard **Connect to Git** flow is awkward.  
The workflow **`.github/workflows/cloudflare-pages.yml`** in `guzmmelier-site` builds and deploys on every push to `main` or `staging`.

Full platform context: **`docs/platform-architecture.md`**

---

## What you need

| Secret | Where to get it |
|--------|-----------------|
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → Create Token → **Edit Cloudflare Pages** template |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → any zone → Overview → right sidebar **Account ID** |
| `VITE_SHOPIFY_STORE_DOMAIN` | Your Shopify store domain (e.g. `guzmmelier.myshopify.com`) |
| `VITE_SHOPIFY_STOREFRONT_TOKEN` | Already on GitHub or from `guzmmelier-site/.env` |

---

## Step 1 — Create API token (Cloudflare dashboard)

1. [https://dash.cloudflare.com/profile/api-tokens](https://dash.cloudflare.com/profile/api-tokens)
2. **Create Token** → use template **Edit Cloudflare Pages**
3. Account Resources: include your account
4. Create → copy token (shown once)

---

## Step 2 — Copy Account ID

1. [https://dash.cloudflare.com](https://dash.cloudflare.com) → select **guzmmelier.com** (or any site)
2. Overview → **Account ID** (right column) → copy

---

## Step 3 — Add GitHub secrets

```powershell
gh secret set CLOUDFLARE_API_TOKEN -b "YOUR_TOKEN" --repo adistein7-droid/guzmmelier
gh secret set CLOUDFLARE_ACCOUNT_ID -b "YOUR_ACCOUNT_ID" --repo adistein7-droid/guzmmelier
```

Verify VITE secrets exist:

```powershell
gh secret list --repo adistein7-droid/guzmmelier
```

---

## Step 4 — Push workflow and trigger deploy

```powershell
cd c:\PlayGround\guzmmelier-site
git add .github/workflows/cloudflare-pages.yml
git commit -m "ci: deploy to Cloudflare Pages via GitHub Actions"
git push origin main
```

Or manual trigger:

```powershell
gh workflow run cloudflare-pages.yml --repo adistein7-droid/guzmmelier --ref main
```

Watch:

```powershell
gh run list --workflow=cloudflare-pages.yml --repo adistein7-droid/guzmmelier --limit 3
```

First success creates project **`guzmmelier`** at **`https://guzmmelier.pages.dev`**.

---

## Step 5 — Custom domains (Cloudflare dashboard)

1. **Workers & Pages** → **guzmmelier** → **Custom domains**
2. Add **`guzmmelier.com`** (production — `main` branch)
3. Add **`staging.guzmmelier.com`** (preview — assign to **`staging`** branch)

If DNS is not on Cloudflare yet, follow **`docs/cloudflare-migration.md`** Part 2 (nameservers).

---

## Branch behavior

| Push to | Cloudflare | Banner |
|---------|------------|--------|
| `staging` | Preview deployment | Amber (`VITE_APP_ENV=staging`) |
| `main` | Production deployment | None |

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Missing secrets error | Add `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` |
| Build OK, deploy fails | Token needs **Cloudflare Pages Edit** permission |
| No products on site | Check `VITE_SHOPIFY_*` secrets |
| Still runs Hostinger workflow | Push triggers disabled on hostinger workflows — ignore old failures |

---

*2026-06-14 — terminal-agent deliverable; complements docs/cloudflare-migration.md dashboard path*
