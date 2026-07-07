---
title: "Project Context: GUZMMELIER Platform (both repos)"
status: "canonical"
created: "2026-07-07"
scope: "Whole platform — supersedes stale references in product-brief-adi_s.md (Lovable prompts) and epic 10 (Hostinger)"
read_with: "docs/platform-architecture.md, c:/PlayGround/CLAUDE.md, c:/PlayGround/guzmmelier-site/CLAUDE.md"
---

# Project Context: The GUZMMELIER Platform

This is the BMAD brownfield project-context document for the ENTIRE platform —
both repos — written 2026-07-07. Any BMAD workflow (PRD, architecture, epics,
quick-dev) run against this workspace must load this file first. Where older
planning artifacts conflict with this document, THIS document wins.

## 1. Vision (why any of this exists)

The Guzmmelier (guzmmelier.com) is a premium online art gallery founded and
operated single-handedly by Adi. It sells one-of-a-kind originals and numbered
limited editions — paintings, framed prints, figurative clay sculpture, and
3D-printed pop-art pieces (TubeFace™) — to collectors, in Hebrew and English.

The brand promise is deliberate rarity with provenance: every acquired work
ships with a hand-signed Certificate of Authenticity (COA), auto-issued to the
buyer's collector account. The voice is premium, curated, story-driven — never
marketplace-generic.

The strategic bet: the founder's hours are the growth bottleneck, so the
platform automates everything repeatable. adi_s (the AI pipeline) turns "artist
name + links + product photos" into researched, brand-checked, ready-to-publish
Shopify listings; the site reads Shopify live so catalog growth needs zero
deploys. Target operating model: onboarding a new artist costs ~15–20 minutes
of human review instead of days.

Near-term commercial goals (July 2026):
- Isracard (Israeli acquirer) approval for card processing — compliance work
  shipped to staging 2026-07-07 (see §5).
- Paid advertising campaign next week — production stability is priority #1.
- A new product arriving within days → upload via adi_s, set as homepage hero
  via the `adi_s.home_curation` metafield, add Hebrew copy.

## 2. The two repos and how they mesh

| Repo | Path | Role |
|------|------|------|
| adi-main | c:\PlayGround\adi-main\adi-main | `adi_s` CLI: 4-agent pipeline (Research → Content → QA → Executor), Shopify Admin-API push of DRAFT products, store dashboard (`dashboard` command → http://127.0.0.1:4317), Jun assistant, curation scripts |
| guzmmelier-site | c:\PlayGround\guzmmelier-site | Public storefront: React + Vite + TS + Tailwind + shadcn/ui + Zustand. GitHub `adistein7-droid/guzmmelier` |

SAME Shopify store backs both (`guzmmelier.myshopify.com`): adi_s WRITES via
Admin API; the site READS via Storefront API. Catalog, copy, and homepage
curation changes are Shopify data — live on the site instantly, NO redeploy.
Site code changes deploy via Cloudflare Pages: `staging` branch →
staging.guzmmelier.com (amber banner), `main` → guzmmelier.com. Ship flow:
work on staging → Adi approves in browser → `git push origin staging:main`.

Auth, collector profiles, COA certificates: Supabase project
`abhdughlrupzgtqafomx` — see §4 for the critical ownership discovery.

Key site i18n conventions: custom catalog in `src/lib/i18n/messages.ts` (not
i18next); Hebrew product copy in Shopify metafields `adi_s.title_he` /
`adi_s.description_he`; legal pages as `LegalContent` objects in
`src/lib/legal/*.ts` rendered by `LegalPage.tsx` at `/x` (EN) + `/he/x` (HE);
"סל" for cart; IS 5568 / WCAG 2.0 AA patterns (skip link, focus rings,
Hebrew aria-labels, logical CSS properties for RTL).

## 3. History in one paragraph (what was abandoned and why)

Site scaffolded in Lovable → exported to Git → Lovable ABANDONED (cost,
black-box edits). Hosting attempted on Hostinger FTP → ABANDONED (Cloudflare
proxy blocked FTP) → Cloudflare Pages is the only hosting. NEVER use Lovable
for day-to-day work; never debug Hostinger. Epic 10's "Hostinger deploy" in
older BMAD artifacts is superseded by
`sprint-change-proposal-2026-06-14-cloudflare-hosting.md`.

## 4. CRITICAL discovery (2026-07-07): the backend is Lovable Cloud

The "Supabase project" is NOT a normal supabase.com project. It is a Lovable
Cloud managed instance living INSIDE the old Lovable project ("Guzmmelier
Gallery Hub", owner login: Google adistein7@gmail.com on lovable.dev).
Consequences:

- It is invisible on supabase.com dashboards (any account). Supabase CLI
  (`supabase link/functions deploy`) does NOT work against it.
- Database DDL/RLS changes are made via Lovable → project → Cloud → SQL editor
  (raw SQL works; this is how the admin-profiles RLS policy was applied
  2026-07-07).
- Edge function code (`shopify-order-webhook`, issues COAs on paid orders) is
  VIEWABLE in Lovable but edit/deploy is pay-gated. The repo carries an
  improved version (guest-buyer COA fix) that CANNOT currently be deployed.
  DECISION: deferred; guests get COAs manually via /admin/certificates.
- Lovable's GitHub sync is disconnected. DO NOT reconnect it — the repo has
  diverged for months and a sync risks stale overwrites.
- STRATEGIC BACKLOG ITEM (post-ad-week): migrate off Lovable Cloud to a
  user-owned Supabase project (Lovable Cloud has "export data"); that restores
  CLI, migrations, and function deploys, and removes the last Lovable
  dependency. This is the single biggest infrastructure risk on the platform
  (production DB on an abandoned platform's 2 GB free tier).
- Shopify webhook "Order payment" → the function URL is registered and correct.

## 5. Current state (2026-07-07 evening)

Shipped to origin/staging, AWAITING Adi's browser approval then push to main:
- 86a0a77 Isracard compliance: cancellation policy rewrite (מדיניות ביטול
  עסקה per חוק הגנת הצרכן — channels, 14-day refund, special-manufacture
  exception naming made-to-order 3D-printed/commissioned pieces), business
  details (Guzmmelier — Adi Stein, Holon, 054-785-1616, guzjun01@gmail.com)
  in footer + contact page via `src/lib/business-config.ts`, PCI-DSS external
  payment page note in cart, fixed "final sale" copy that contradicted the law,
  read-only catalog audit script `scripts/audit-products.mjs`.
- Plus 4 earlier commits: guest-COA webhook fix (undeployable, see §4),
  newsletter signup (Cloudflare `SHOPIFY_ADMIN_TOKEN` env now set in
  Production+Preview), collectors admin page (RLS migration applied), Hebrew
  copy data.

Done today besides code: Shopify Admin token located (adi-main .env), scopes
verified (write_customers/products), copied to guzmmelier-site/.env and into
Cloudflare Pages secrets. Supabase RLS migration applied via Lovable SQL
editor. Hebrew copy dry-run clean (34/34) — LIVE write still needs Adi's
explicit go (it hits production Shopify data instantly).

In flight via a browser web-agent: adi_s.medium/dimensions metafields for 22
Itzik Mevorah products (strict rule: only values stated verbatim in the
product's own description; never invent) + newsletter verification on staging.

Catalog snapshot (audit 2026-07-07): 34 products, all priced-or-inquire with
descriptions; 3 contact-for-price TubeFace pieces; 22 Itzik products missing
medium/dimensions metafields; Hebrew metafields pending the live write.

## 6. Roadmap (ordered)

1. Adi approves staging → `git push origin staging:main` (Isracard package live).
2. Hebrew copy live write (`node scripts/set-product-hebrew.mjs`) on Adi's go.
3. New product arrival: adi_s onboarding → homepage hero via
   `adi_s.home_curation` → Hebrew copy for it.
4. Ad week: stability freeze; monitor orders; manual COAs for guest buyers.
5. Post-ad-week: Lovable Cloud → owned Supabase migration (unblocks edge
   function deploy); then deploy guest-COA fix.
6. Open epics from older artifacts still valid: 10.5 multi-artist site UI
   (partially done), 10.4 go-live verification. Isracard gateway choice + named
   disclosure once approved.

## 7. Hard rules for all agents

- Windows PowerShell: `;` not `&&`; no heredocs (use `git commit -F file`).
- NEVER print/log/commit secrets (shpat_ tokens, .env). guzmmelier-site has
  line-ending noise in git status — stage files EXPLICITLY, never `git add -A`.
- guzmmelier-site\CLAUDE.md is intentionally untracked.
- Adi handles dashboards (Shopify/Cloudflare/Lovable) and anything requiring
  passwords; agents do git/node/CLI and prepare copy-paste browser-agent
  prompts.
- Staging first for all site changes; production pushes only on Adi's word.
- BMAD artifacts live in `_bmad-output/` (this folder); BMAD v6 install in
  `_bmad/` + `.agents/skills/bmad-*`. For new work items use the brownfield
  flow: this context doc → PRD/epics as needed → sprint-status.yaml updates.
