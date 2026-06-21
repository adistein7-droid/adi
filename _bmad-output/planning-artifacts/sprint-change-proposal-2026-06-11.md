# Sprint Change Proposal — adi_s

**Date:** 2026-06-11  
**Author:** Correct Course workflow (BMAD)  
**Operator:** Adi  
**Status:** Approved (2026-06-11)  
**Mode:** Batch (full proposal for review)

---

## Section 1: Issue Summary

### Problem statement

The **implemented product has outpaced the planning artifacts**. Epics 1–9 are complete and Epic 10 adi_s deliverables are done, but the PRD, epics file, and architecture still describe the **original MS1 model** (four agents, Lovable paste per artist, manual Shopify assembly). Live work on **Itzik Mevorah** introduced capabilities and operating realities not captured in sprint planning:

1. **Headless Shopify** — site reads Storefront API; Lovable is scaffold-only; Hostinger hosts static `dist/`.
2. **Fifth agent flow** — `adi_s enhance` (Epic 9, built but absent from original PRD/epics.md).
3. **Brownfield store ops** — 22 manually uploaded listings reconciled via one-off script (`reconcile-itzik-manual.mjs`); not a first-class command.
4. **Single-artist catalog at scale** — 25 products, 4 series collections; not the “3–5 products per new artist” assumption.
5. **Autonomy vision** — operator wants the system to run with interruptions only for new uploads and problems (PRD MS2); **no epic or stories exist**.
6. **Epic 10 incomplete in practice** — docs delivered; **Lovable wiring + Shopify publish + Hostinger deploy** remain operator steps; site is not yet live to buyers.
7. **Parallel buyer backend** — certificate/edition flow (`/admin/artworks`, webhooks) lives in Lovable/backend; **handle sync** with Shopify not specified in adi_s contract.

### Triggering context

| Item | Detail |
|------|--------|
| **Primary trigger** | Real-world Itzik Mevorah onboarding + store cleanup exposed planning drift |
| **Discovery** | Sprint status shows Epic 10 in-progress; operator steps undocumented as stories; PRD MS2 unscheduled |
| **Evidence** | 25 Shopify products (22 ACTIVE), `enhance` live-tested, reconcile script run, `docs/headless-shopify-architecture.md` marked “Proposed”, epics.md ends at Epic 8 |

### Core problem category

**Strategic pivot + new requirements emerged from stakeholders** — not a failed approach. MS1 engine succeeded; the **surrounding operating model** (site, store hygiene, autonomy) needs formal replanning.

---

## Section 2: Impact Analysis

### Epic impact

| Epic | Status | Impact |
|------|--------|--------|
| **1–8** | Done | No rollback. Minor doc note: Epic 8 complete including 8.7 whole-run retry. |
| **9** | Done (sprint only) | **Missing from epics.md** — must add Epic 9 stories retroactively for traceability. |
| **10** | In-progress | **Split:** 10.1 done (adi_s/metafields/docs); 10.2–10.3 are **operator-executed** — reclassify as `done` (deliverable) + new **operator checklist story** OR move site deploy to Epic 10.4 with acceptance = “site shows 22+ published products”. |
| **New 11** | — | **Store reconcile** — formalize manual-upload fix path. |
| **New 12** | **Operator toolkit** — `doctor`, optional `publish`, decision inbox. |
| **New 13** | **Autonomy (MS2 phase 1)** — folder watch, scheduled enhance preview, notify-only. |
| **New 14** | **Handle & publication contract** — Shopify handle = registry slug; optional publish API. |

### Story impact (existing)

- **No stories invalidated** — nothing needs rollback.
- **Stories to add:** Epic 9 (4 stories, mirror sprint-status), Epic 10 closure story, Epics 11–14 (see Section 4).

### Artifact conflicts

| Artifact | Conflict | Action needed |
|----------|----------|---------------|
| **PRD** | Describes 4 agents only; Lovable paste as ongoing per-artist workflow; MS2 unscoped | Update Executive Summary, agent count, site model, MS1 done criteria, MS2 epic map |
| **Product brief** | “Paste prompt into Lovable for each artist” | Add headless exception; Lovable = initial build only |
| **epics.md** | Stops at Epic 8 | Append Epics 9–14 |
| **architecture.md** (planning) | May predate headless spec | Cross-link `docs/headless-shopify-architecture.md`; set status **Accepted** for D1–D5 |
| **headless-shopify-architecture.md** | Status: Proposed | Accept decisions implemented in code (metafields, enhance, push) |
| **sprint-status.yaml** | Epic 10 ambiguous | Close 10.1–10.3 per proposal; add 11–14 backlog |
| **UX** | No formal UX doc | N/A — site UX owned by Lovable; adi_s UX = CLI + review markdown files |

### Technical impact

- **Code:** Reconcile script → `adi_s reconcile` command; new `adi_s doctor`; optional `adi_s publish`.
- **Shopify:** Publication to Online Store remains operator-critical path until `publish` exists.
- **Site:** Storefront token + publish gate — no adi_s code change fixes empty Storefront queries.
- **Certificates:** Requires Lovable/backend handle registry aligned with Shopify `product.handle` — adi_s should set/sync handle on push/update (Epic 14).

---

## Section 3: Recommended Approach

### Selected path: **Hybrid — Direct Adjustment + PRD MVP Review**

| Option | Viable? | Notes |
|--------|---------|-------|
| **1. Direct Adjustment** | ✅ Primary | Add epics/stories; update PRD sections; close Epic 10 with clear operator AC |
| **2. Rollback** | ❌ | No benefit — core pipeline works |
| **3. MVP Review** | ✅ Partial | **MS1 redefined as done** when: engine + enhance + headless contract + first artist catalog in Shopify. **MS2** scoped as Epics 11–13, not full autonomy day one |

### Rationale

- Preserves all shipped code and momentum.
- Aligns planning docs with reality without restarting PRD from scratch.
- Sequences next work: **live site (Epic 10 close)** → **operator tools (12)** → **reconcile command (11)** → **autonomy (13)** → **handle sync (14)**.

### Effort, risk, timeline

| Phase | Effort | Risk | Timeline hint |
|-------|--------|------|---------------|
| Doc updates (PRD, epics, sprint-status) | Low | Low | Same session after approval |
| Epic 10 operator close (Lovable + publish + Hostinger) | Medium | Medium — env/publish mistakes | 1–2 days operator time |
| Epic 11–12 CLI | Medium | Low | 1 sprint |
| Epic 13 autonomy | Medium–High | Medium — scope creep | 1–2 sprints |
| Epic 14 handles + publish | Low–Medium | Low | 1 sprint |

---

## Section 4: Detailed Change Proposals

### 4.1 PRD modifications

#### PRD — Executive Summary (add paragraph)

**OLD (implicit):** Four agents; Lovable prompt per artist; founder publishes manually.

**NEW (add):**

> MS1 delivery includes a **headless Shopify read model**: the public site reads live product/collection data via the Storefront API (static host on Hostinger). Lovable is used for **initial site build and export to Git**, not per-artist page generation. A fifth capability, **`adi_s enhance`**, improves existing Shopify listings preview-first with original backup. Store reconciliation for manually uploaded products is supported via operator tooling (Epic 11).

**Rationale:** Matches implemented architecture and Itzik Mevorah work.

---

#### PRD — Milestones

**OLD:**

```
MS1: Human-initiated artist onboarding workflow (CLI → 4 agents → Shopify drafts + preview + Lovable prompt)
MS2: Autonomous optimization flows (SEO monitoring, content freshness, cross-artist intelligence, quality drift detection)
```

**NEW:**

```
MS1: DONE when — validate → run → push → enhance available; headless metafield contract live; at least one artist catalog in Shopify with polished listings.
MS1b: Live public site — Storefront-wired static site deployed; published products visible (Epic 10 close).
MS2 Phase 1: Operator autonomy — doctor, inbox, folder watch, scheduled enhance preview (Epic 13).
MS2 Phase 2: Proactive research & optimization suggestions (deferred).
```

**Rationale:** MS1 engine is done; “live site” and “autonomy” are explicit follow-ons.

---

#### PRD — Publishing Safety (clarify)

**OLD:** “Any live publishing or auto-update behavior is out of scope for MS1”

**NEW:** “adi_s does not auto-publish by default. **`adi_s publish` (optional, Epic 14)** may publish operator-selected collections after explicit flag. Enhance `--apply` updates listing copy but does not change product status.”

**Rationale:** Reflects enhance + future publish command without violating draft-first default.

---

### 4.2 Epics.md — append Epics 9–14 (summary)

#### Epic 9: Enhance existing listings ✅ DONE

| Story | Title | Status |
|-------|-------|--------|
| 9.1 | Admin read/update client | done |
| 9.2 | Enhance pipeline | done |
| 9.3 | `adi_s enhance` command (preview/`--apply`, `--input-dir`) | done |
| 9.4 | Enhance tests + live validation | done |

---

#### Epic 10: Functional headless site — REVISED

| Story | Title | Status | Acceptance |
|-------|-------|--------|------------|
| 10.1 | Storefront metafields + read model spec | done | PUBLIC_READ metafields; docs |
| 10.2 | Lovable Storefront wiring | **operator** | Site fetches `itzik-mevorah` products; series tabs work |
| 10.3 | Hostinger deploy + SPA routing | **operator** | `dist/` live; deep links work |
| 10.4 | **NEW** Go-live verification | ready-for-dev | ≥22 published products visible; inquire CTA on contact_for_price |

**Rationale:** Separates adi_s deliverables (done) from operator go-live (remaining).

---

#### Epic 11: Reconcile manual uploads — BACKLOG

**Goal:** Replace one-off script with `adi_s reconcile --input-dir <artist> [--apply]`.

**Stories (proposed):**
- 11.1 Delete duplicate empty collections (safe rules)
- 11.2 Normalize vendor, metafields, tags, collection assignment
- 11.3 Series heuristics + `--series-map` override
- 11.4 Chain to enhance after reconcile
- 11.5 Tests with InMemoryShopifyClient

---

#### Epic 12: Operator toolkit — BACKLOG

**Stories (proposed):**
- 12.1 `adi_s doctor` — env, Shopify ping, publish/draft counts, last run age
- 12.2 Decision inbox file (`outputs/_inbox/decisions.md`) after QA block / push fail
- 12.3 `list-shop-inventory` as subcommand or doctor section

---

#### Epic 13: Autonomy phase 1 (MS2) — BACKLOG

**Stories (proposed):**
- 13.1 Watch `inputs/` for new artist folders → inbox notification
- 13.2 Scheduled enhance preview (cron/Task Scheduler doc + `--collection`)
- 13.3 “Interrupt only when” rules doc in user-guide

---

#### Epic 14: Publication & handle contract — BACKLOG

**Stories (proposed):**
- 14.1 Set Shopify product `handle` from `adi_s.product_slug` on push/update
- 14.2 Optional `adi_s publish --collection <handle>`
- 14.3 Document certificate registry handle requirement (cross-link Lovable backend)

---

### 4.3 Architecture updates

**File:** `docs/headless-shopify-architecture.md`

**OLD:** `Status: Proposed (awaiting build approval)`

**NEW:** `Status: Accepted — implemented through Epic 9; Epic 10–14 extend operator and site layers.`

**Add section:** “Certificate / edition backend (external)” — Shopify `product.handle` MUST match `/admin/artworks` registry; adi_s owns handle on push (Epic 14).

---

### 4.4 sprint-status.yaml — proposed delta

```yaml
  epic-10: in-progress
  10-1-storefront-data-layer: done
  10-2-lovable-site-functional: ready-for-dev      # operator
  10-3-export-and-hostinger-deploy: ready-for-dev  # operator
  10-4-go-live-verification: ready-for-dev         # NEW

  epic-11: backlog   # reconcile command
  epic-12: backlog   # operator toolkit
  epic-13: backlog   # autonomy phase 1
  epic-14: backlog   # publish + handle sync
```

---

## Section 5: Implementation Handoff

### Change scope classification: **Moderate**

Requires backlog reorganization (PO/DEV) and operator execution for Epic 10 close. No rollback.

### Handoff recipients

| Role | Responsibility |
|------|----------------|
| **Adi (operator)** | Epic 10.2–10.4: Lovable prompt, publish products/collections, Hostinger deploy, verify live grid |
| **Developer agent** | After approval: update PRD/epics/sprint-status; implement Epics 11–14 in priority order |
| **PM (BMAD)** | Optional: refresh product brief; schedule Epic 13 scope review |

### Success criteria

1. Planning artifacts reflect headless + enhance + MS1 done / MS1b / MS2 phasing.
2. Epic 10 closed when live site shows published Itzik catalog with inquire CTAs.
3. `reconcile-itzik-manual.mjs` superseded by `adi_s reconcile` within Epic 11.
4. `adi_s doctor` gives green/red status in one command (Epic 12).
5. No planning doc still claims “paste Lovable prompt per new artist” as the ongoing site model.

### Immediate next steps (after approval)

1. Apply artifact updates (PRD sections, epics append, sprint-status.yaml).
2. Adi executes Epic 10 operator checklist (publish + Lovable + Hostinger).
3. Run `bmad-sprint-planning` or `bmad-create-story` for Epic 11.1.

---

## Checklist completion summary

| Section | Status |
|---------|--------|
| 1. Trigger & context | [x] Done |
| 2. Epic impact | [x] Done |
| 3. Artifact conflicts | [x] Done |
| 4. Path forward | [x] Done — Hybrid Option 1 + 3 |
| 5. Proposal components | [x] Done |
| 6. User approval | [!] **Action-needed** |
| 6.4 sprint-status update | [!] Pending approval |
| 6.5 Handoff confirm | [!] Pending approval |

---

## Approval

**Do you approve this Sprint Change Proposal for implementation?**

- **yes** — Apply doc updates to PRD/epics/sprint-status and begin Epic 10 operator close + Epic 11 planning.
- **revise** — Specify sections to change.
- **no** — Hold implementation; document reason.

**Approved by Adi on 2026-06-11.** Artifacts updated same day.
