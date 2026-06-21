# ~~Autonomous Hostinger deploy~~ — DEPRECATED

> **Do not use this guide.** Hostinger FTP deploy from GitHub Actions failed (Cloudflare-proxied domain, port 21 blocked).  
> **Use instead:** [`docs/cloudflare-migration.md`](cloudflare-migration.md) and [`docs/platform-architecture.md`](platform-architecture.md).

This file is kept for historical reference only.

---

# Autonomous Hostinger deploy (legacy)

**Problem:** FTP port 21 is blocked on many networks (including Cursor). Manual uploads don't scale.

**Solution attempted:** GitHub Actions builds `dist/` on GitHub's servers and FTPs to Hostinger.  
**Result:** Failed — GitHub runners cannot reach Hostinger FTP reliably.

---

## One-time setup (~5 minutes) — LEGACY

### 1. Add secrets to GitHub repo `adistein7-droid/guzmmelier`

| Secret | Value |
|--------|--------|
| `HOSTINGER_FTP_HOST` | FTP IP from hPanel (NOT `guzmmelier.com` if Cloudflare-proxied) |
| `HOSTINGER_FTP_USER` | FTP username |
| `HOSTINGER_FTP_PASSWORD` | FTP password |
| `VITE_SHOPIFY_STORE_DOMAIN` | Shopify store domain |
| `VITE_SHOPIFY_STOREFRONT_TOKEN` | Storefront token |

---

*Deprecated 2026-06-14 — superseded by Cloudflare Pages per BMAD sprint-change-proposal-2026-06-14-cloudflare-hosting.md*
