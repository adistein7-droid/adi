# Agent guide — autonomous site operations

When Adi asks to change the **live Guzmmelier site**, run these yourself. Edit `guzmmelier-site` in Cursor and push to Git — do not use Lovable or Hostinger File Manager.

**Site origin:** Base React code was scaffolded in Lovable, exported to Git, and abandoned to cut costs. All changes are normal code commits now.

**Canonical architecture:** [`docs/platform-architecture.md`](docs/platform-architecture.md)

## Hosting — Cloudflare Pages only

| What | How |
|------|-----|
| **Test site** | `staging` branch → `staging.guzmmelier.com` or `*.pages.dev` |
| **Live site** | `main` branch → `guzmmelier.com` |
| **Deploy** | `git push` → Cloudflare auto-builds (~2 min) |
| **Setup** | `docs/cloudflare-migration.md` |

**Never** debug Hostinger FTP, re-run `deploy-*-hostinger.yml`, or set `HOSTINGER_FTP_*` secrets.

---

## Two agent types — always give Adi both prompts

| Agent | Can do | Cannot do |
|-------|--------|-----------|
| **Terminal agent** (Cursor) | `git`, `gh`, `npm`, edit files, push branches | Browse live URLs reliably |
| **Browser agent** | Verify URLs, read Cloudflare/GitHub logs, amber banner | Terminal, `git`, secrets |

Every operator reply ends with **TERMINAL AGENT PROMPT** + **BROWSER AGENT PROMPT** blocks.

---

## Staging first (UI / layout)

**Never push site code to `main` unless Adi says “go live”.**

| Environment | Branch | URL |
|-------------|--------|-----|
| Staging | `staging` | https://staging.guzmmelier.com |
| Production | `main` | https://guzmmelier.com |

Shopify data is **shared** on both — only site code differs until merge.

### Site code workflow

1. `cd c:\PlayGround\guzmmelier-site && git checkout staging`
2. Edit `src/` or `public/`
3. `npm run build` (must pass)
4. Commit + push **`staging` only**
5. Tell Adi: review staging URL (amber bar = test site)
6. After approval: merge `staging` → `main`, push `main`
7. Sync: `git checkout staging && git merge main && git push`

See `docs/staging-site.md`.

---

## Shopify-only changes (no redeploy)

From `adi-main`:

```bash
node --env-file=.env --import tsx scripts/site-publish.mjs --apply --skip-deploy
```

Or: `adi_s push`, `set-homepage-curation.mjs --apply`, homepage.json edits.

Live on **both** URLs immediately — site reads Shopify on every visit.

### site-publish flags

| Flag | Effect |
|------|--------|
| `--skip-shopify` | Build only |
| `--skip-build` | Shopify + skip build |
| `--skip-deploy` | **Default path** — Shopify + build check, no FTP (use git push for deploy) |

---

## Adi's plain-English → actions

| Adi says | You do |
|-----------|--------|
| "Change homepage layout" / "polish site" | Edit `guzmmelier-site` on **`staging`** → push → send staging URL |
| "Go live" / "push to production" | Merge `staging` → `main`, push |
| "Homepage: 3 one line, 3 color…" | Edit `inputs/site/homepage.json` → curation script — no redeploy |
| "New artist" | Copy `config/artists/_template.yaml` → run `adi_s run` + `push` → `node --env-file=.env scripts/onboard-artist.mjs <handle> --apply` — see **`docs/artist-onboarding-playbook.md`** |
| "Publish the site" (ambiguous) | Default: **staging first** |
| "What needs attention?" | `adi_s jun brief` |
| "Set up hosting" | `docs/cloudflare-migration.md` |

---

## Required env (`adi-main/.env`, gitignored)

```env
OPENAI_API_KEY=...
SHOPIFY_STORE_DOMAIN=guzmmelier.myshopify.com
SHOPIFY_ADMIN_API_ACCESS_TOKEN=shpat_...
SHOPIFY_API_SECRET_KEY=shpss_...
GUZMMELIER_SITE_PATH=c:\PlayGround\guzmmelier-site
```

`guzmmelier-site/.env` needs `VITE_SHOPIFY_*` for local builds. Cloudflare Pages env vars for production/preview deploys.

---

## Product / catalog

`adi_s enhance` / `adi_s push` — **no redeploy**. Redeploy only when **site code** changes (Cloudflare).

**New artist playbook:** [`docs/artist-onboarding-playbook.md`](docs/artist-onboarding-playbook.md)

```bash
node --env-file=.env scripts/onboard-artist.mjs <handle>        # dry-run
node --env-file=.env scripts/onboard-artist.mjs <handle> --apply
node --env-file=.env scripts/verify-artist.mjs <handle>
```

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Empty homepage images | Run homepage curation script; verify collections published |
| Build fails | `cd guzmmelier-site && npm install && npm run build` |
| Staging no amber bar | Set `VITE_APP_ENV=staging` in Cloudflare **Preview** env |
| Old Hostinger Actions failing | **Ignore** — deprecated; use Cloudflare Pages |

---

## BMAD

Hosting pivot documented in `_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-14-cloudflare-hosting.md`.  
adi_s CLI architecture unchanged in `_bmad-output/planning-artifacts/architecture.md`.
