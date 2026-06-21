# Guzmmelier platform architecture

**Status:** Canonical — June 2026  
**Audience:** Adi (operator) + Cursor / web agents  
**Read this first** before any deploy, staging, or hosting work.

---

## 1. What we built (one sentence)

**adi_s** fills and grooms **Shopify**; **guzmmelier-site** (React/Vite SPA) reads Shopify live and is hosted on **Cloudflare Pages**; **Cursor agents** edit code and push to Git.

> **Origin note:** The React/Tailwind **base site** was first generated in [Lovable](https://lovable.dev), then **exported to Git and abandoned** to cut subscription cost and avoid pasting Lovable prompts for every change. All site work is now normal code in `guzmmelier-site`. adi_s never outputs Lovable prompts.

---

## 2. How we got here (history & lessons)

### Phase 1 — Lovable (scaffold only — finished)

| What | Detail |
|------|--------|
| **Role** | AI site builder — generated the **initial** React/Tailwind storefront; we exported the repo to Git |
| **Why we left** | Subscription cost; every layout/copy change meant another Lovable chat prompt; black-box edits risked breaking Shopify wiring |
| **What we kept** | The exported repo (`guzmmelier-site`), Storefront API wiring, design tokens, Supabase edge functions (hosted on Supabase, originally provisioned via Lovable) |
| **What we dropped** | Lovable subscription, `lovable_prompt.md` workflow, Lovable auth SDK — **never use Lovable for day-to-day work** |

### Phase 2 — Hostinger (static hosting attempt)

| What | Detail |
|------|--------|
| **Role** | Cheap shared hosting — upload `dist/` to `public_html` |
| **Flow tried** | GitHub Actions → FTPS → Hostinger; also manual File Manager uploads |
| **Why we left** | **FTP from GitHub never worked reliably:** domain proxied through Cloudflare → FTP hit Cloudflare IPs (port 21 blocked); even direct IP timed out from GitHub runners. Manual uploads don't scale; agents can't operate File Manager |
| **What we kept** | Domain registration (optional); site files that were already uploaded keep production live until Cloudflare cutover |
| **What we drop** | Hostinger **web hosting** plan after Cloudflare is live; all `deploy-*-hostinger.yml` workflows are **deprecated** |

### Phase 3 — Cloudflare Pages (current target)

| What | Detail |
|------|--------|
| **Role** | Host the static site; auto-build on `git push` |
| **Test site** | `staging` branch → preview URL or `staging.guzmmelier.com` |
| **Live site** | `main` branch → `guzmmelier.com` |
| **Why this wins** | No FTP; agents push to GitHub; builds run in Cloudflare; free tier; same Shopify headless model |
| **Setup guide** | `docs/cloudflare-migration.md` |

---

## 3. System architecture (today)

```mermaid
flowchart TB
  subgraph Operator["Adi + agents"]
    ADI["adi-main\nadi_s CLI + scripts"]
    GIT["git push"]
  end

  subgraph Content["Content engine"]
    IN["inputs/&lt;artist&gt;/"]
    RUN["adi_s run → push → enhance"]
    IN --> RUN
  end

  subgraph Shopify["Shopify — source of truth"]
    ADMIN["Admin API\nproducts, collections, metafields"]
    STORE["Storefront API\nlive catalog + checkout"]
    ADMIN --> STORE
  end

  subgraph Site["guzmmelier-site — GitHub"]
    STG["staging branch"]
    MAIN["main branch"]
  end

  subgraph CF["Cloudflare Pages"]
    PREV["Preview / staging URL"]
    PROD["guzmmelier.com"]
  end

  subgraph Legacy["Deprecated — do not use"]
    HST["Hostinger FTP"]
  end

  RUN -->|Admin API| ADMIN
  ADI --> RUN
  GIT --> STG --> PREV
  GIT --> MAIN --> PROD
  STORE -->|client-side read| PREV
  STORE -->|client-side read| PROD
  HST -.->|abandoned| X[❌]
```

### Repositories

| Repo | Path | Purpose |
|------|------|---------|
| **adi-main** | `c:\PlayGround\adi-main\adi-main` | AI pipeline, Shopify push, Jun, homepage curation, docs |
| **guzmmelier-site** | `c:\PlayGround\guzmmelier-site` | Public React site (GitHub: `adistein7-droid/guzmmelier`) |

### Services

| Service | Role | Changes need redeploy? |
|---------|------|----------------------|
| **Shopify Admin** | Products, collections, homepage curation metafields, images | **No** — site reads live on every visit |
| **Shopify Storefront** | Public catalog + checkout | **No** |
| **Cloudflare Pages** | Hosts `dist/` from Git | **Yes** — only when **site code** changes |
| **Supabase** | Auth, certificates webhook, admin edge functions | Separate; originally set up during Lovable export |
| **Hostinger** | Legacy host + optional domain registrar | **Cancel web hosting** after Cloudflare |

---

## 4. Staging vs production

| | **Test (staging)** | **Live (production)** |
|---|-------------------|----------------------|
| **Branch** | `staging` | `main` |
| **URL** | `staging.guzmmelier.com` or `*.pages.dev` | `guzmmelier.com` |
| **Banner** | Amber “Staging preview” (`VITE_APP_ENV=staging` **or** `staging.*` hostname) | None |
| **Shopify data** | Same live catalog | Same live catalog |
| **Rule** | All UI/layout work here first | Merge only after Adi approves |

See `docs/staging-site.md`.

---

## 5. Operator workflows

### New artist (catalog)

**Playbook:** [`docs/artist-onboarding-playbook.md`](artist-onboarding-playbook.md)

```
cp config/artists/_template.yaml config/artists/<handle>.yaml   # fill in series, tier, commerce
adi_s validate inputs/<artist>/
adi_s run inputs/<artist>/          # Research → Presentation → Content → QA → outputs/
adi_s push outputs/<artist>/run_*/  # Shopify drafts
node --env-file=.env scripts/onboard-artist.mjs <artist> --apply  # tags, publish, verify
# Site: guzmmelier-site staging — constants.ts + artist page (see playbook Phase 4)
```

### Homepage mix / portrait / exhibition (Shopify only)

```
# Edit inputs/site/homepage.json or assets
node --env-file=.env --import tsx scripts/set-homepage-curation.mjs --apply
# Live on both staging and production URLs immediately
```

### Site design / layout change

```
cd guzmmelier-site
git checkout staging
# edit src/ …
npm run build
git commit && git push origin staging
# Adi reviews staging URL → then merge staging → main → push
# Cloudflare rebuilds production in ~2 min
```

### Daily health

```
adi_s doctor          # Shopify + last run
adi_s jun brief       # orders, catalog, queue
```

---

## 6. What adi_s outputs vs what the site is

| Output | Used? | Purpose |
|--------|-------|---------|
| Shopify payloads | ✅ | `adi_s push` |
| `presentation_brief.json` / `presentation-brief.md` | ✅ | UX spec — paste into Cursor on `guzmmelier-site` |
| `preview.html` | ✅ | Local copy review before push |
| Site UI changes | ✅ | Implement brief on `staging` → merge `main` |

New artists appear on the site via **Shopify collections + generic artist pages** — no separate “build prompt” step.

---

## 7. Agent rules (summary)

Full detail: **`AGENTS.md`** at repo root.

- **Hosting:** Cloudflare Pages only — never debug Hostinger FTP
- **Staging first:** UI changes on `staging` branch until Adi says go live
- **Two agent types:** Terminal agent (git/gh/npm) + Browser agent (verify URLs, read logs)
- **Every operator reply** ends with copy-paste prompts for both agents

---

## 8. BMAD alignment

Planning artifacts in `_bmad-output/planning-artifacts/` described Epic 10 as “Hostinger deploy.” That is **superseded** by:

- **`sprint-change-proposal-2026-06-14-cloudflare-hosting.md`** — hosting pivot amendment
- **`docs/headless-shopify-architecture.md`** — Decision D2 updated to Cloudflare Pages

adi_s CLI architecture in `architecture.md` is unchanged (pipeline, agents, Shopify). Only **site hosting** moved.

---

## 9. Document map

| Doc | When to read |
|-----|--------------|
| **This file** | Big picture, history, what talks to what |
| **`docs/artist-onboarding-playbook.md`** | **New artist end-to-end** — adi_s → Shopify → site |
| `config/artists/` | Per-artist YAML contract (`_template.yaml`, `gil-ezra.yaml`) |
| `docs/cloudflare-migration.md` | One-time Cloudflare Pages setup |
| `docs/cloudflare-github-action-setup.md` | GitHub Actions deploy path (API token + secrets) |
| `docs/staging-site.md` | Test vs live workflow |
| `docs/user-guide.md` | Adi command reference |
| `AGENTS.md` | Cursor / terminal agent instructions |
| `docs/headless-shopify-architecture.md` | Shopify metafields, collections, enhance |
| `GETTING_STARTED.md` | First machine setup |
| `docs/hostinger-auto-deploy.md` | **Deprecated** — do not follow |

---

## 10. Next steps (checklist)

- [x] Cloudflare Pages project + dashboard Git deploy
- [x] Production: `guzmmelier.com` on Cloudflare Pages
- [x] Staging custom domain: `staging.guzmmelier.com` → staging branch
- [x] Staging amber bar + production unchanged
- [x] Delete `deploy-*-hostinger.yml` in guzmmelier-site
- [x] Commit `docs/platform-architecture.md` in **both** repos
- [x] Branch workflow: edit `staging` → merge to `main` when approved
- [x] Epic 10.6: pilot second artist (Gil Ezra — see `docs/artist-onboarding-playbook.md`)
- [ ] Epic 10.5: multi-artist site UI (generalize beyond Itzik template — partially done via STORE_CATALOG)
- [ ] Epic 10.4: go-live verification (checkout, inquire, catalog count)
- [ ] Cancel **Hostinger web hosting**
- [ ] Optional: `CLOUDFLARE_API_TOKEN` GitHub secrets for Actions backup deploy

---

*Last updated: 2026-06-15 — Lovable workflow removed from code and docs; base site origin noted above*
