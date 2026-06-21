---
stepsCompleted: [1, 2, 3, 4]
inputDocuments:
  - _bmad-output/planning-artifacts/sprint-change-proposal-2026-06-11.md
  - _bmad-output/planning-artifacts/prd.md
  - docs/headless-shopify-architecture.md
session_topic: 'Make Guzmmelier run mostly on its own — live site + minimal interruptions'
session_goals: 'Prioritized build list; plain-language human vs computer steps; doctor/status check ideas; top 5 actionable this week'
selected_approach: 'impact-vs-effort-matrix'
techniques_used: ['Solution Matrix (impact vs effort)']
ideas_generated: 24
context_file: ''
---

# Brainstorming Session Results

**Facilitator:** BMAD Brainstorming  
**Participant:** Adi  
**Date:** 2026-06-12

---

## Session Overview

**Topic:** Make Guzmmelier run mostly on its own. adi_s is built; 25 Itzik works are in Shopify. Still need the live website. System should only bother Adi when he uploads new art or something breaks.

**Goals:**
- Short prioritized list of what to build next
- Plain-language steps for what Adi does vs what the computer does
- Ideas for "doctor" / status checks so Adi knows the store is OK
- Top 5 actions for this week (impact vs effort)

---

## Technique: Impact vs Effort Matrix

Ideas scored **Impact** (how much it moves toward "runs on its own") and **Effort** (Adi's time or dev time).

| Idea | Impact | Effort | Quadrant |
|------|--------|--------|----------|
| Publish Itzik products to Online Store | High | Low | **Do first** |
| Build + deploy live website (Lovable → Hostinger) | High | Medium | **Do first** |
| Go-live verification (3 URLs, inquire button) | High | Low | **Do first** |
| `adi_s doctor` — one-command health check | High | Medium (dev) | **Schedule dev** |
| Weekly 5-minute manual health ritual (until doctor exists) | Medium | Low | **Do first** |
| Decision inbox (only ping when QA blocks / push fails) | High | Medium (dev) | **Schedule dev** |
| Folder watch — notify when new art folder appears | Medium | Low (dev) | **Later** |
| `adi_s reconcile` for messy manual uploads | Medium | High (dev) | **Later** |
| Scheduled enhance preview (no auto-apply) | Medium | Medium | **Later** |
| Second artist onboarding | High (growth) | High | **Later** |
| SEO research digest | Low (now) | Medium | **Much later** |
| Auto-publish products | Low trust | High risk | **Avoid for now** |

---

## Top 5 — Act on This Week

### 1. Publish your Itzik works (if not already live)
**Why:** Buyers can't see art that's still "draft" in Shopify.  
**You do:** Open Shopify → Products → filter drafts → publish to Online Store (batch or one-by-one).  
**Computer does:** Nothing yet — this is a one-time click job.  
**Done when:** At least 22 products show as **Active** and **Online Store** checked.

### 2. Finish the live website
**Why:** This is the missing piece — Shopify alone isn't your gallery site.  
**You do:** Paste the Lovable build prompt → wire the site to Shopify → export to GitHub → upload to Hostinger.  
**Computer does:** adi_s already prepared the data layer; the site reads live product info from Shopify automatically once wired.  
**Done when:** A friend can open your URL and browse Itzik's art without you explaining anything.

### 3. Run the go-live smoke test
**Why:** Catches broken links before a buyer does.  
**You do:** Open 3 pages (home, one artwork, contact/inquire). Click inquire on a "contact for price" piece.  
**Computer does:** Nothing — manual check this week.  
**Done when:** Art loads, prices/inquire work, no blank pages.

### 4. Start a weekly "5-minute store check" (your manual doctor)
**Why:** Peace of mind until `adi_s doctor` is built.  
**You do:** Every Monday — (a) count unpublished products, (b) open the live site homepage, (c) check last adi_s run folder date.  
**Computer does:** Nothing — write the 3 checks on a sticky note or phone reminder.  
**Done when:** You have a recurring reminder and a simple log (even a notes app).

### 5. Queue `adi_s doctor` for development
**Why:** Replaces your manual Monday check with one command that says green / yellow / red.  
**You do:** Ask dev agent to build Epic 12.1 — one sentence: "I want `adi_s doctor` to tell me if the store is OK."  
**Computer will do (once built):** Check Shopify connection, count published vs draft, flag stale runs, print traffic-light status.  
**Done when:** Running one command gives you a clear OK / warning / problem answer.

---

## Human vs Computer — Ongoing Operating Model

| Situation | You do | Computer does |
|-----------|--------|---------------|
| **New art uploaded** | Drop images + notes in artist folder | (Later) Notify you folder appeared; never auto-push without approval |
| **New artist onboarding** | Add folder, run one command, review preview | Research, write, QA, create Shopify drafts |
| **Improve existing listings** | Approve enhance preview | Generate improved copy; apply only when you say so |
| **Store health** | Glance at doctor result Monday | Check APIs, counts, last run age |
| **Something broke** | Read the error message; decide fix or ask for help | Stop safely; write clear message to inbox/log |
| **Website updates** | Approve design changes in Lovable occasionally | Site auto-reads latest Shopify data — no per-product edits |
| **Publishing to web** | Explicit yes (Shopify publish or future `adi_s publish`) | Never auto-publish by default |

**Golden rule:** Computer prepares and checks; you approve anything that goes live or costs money.

---

## Doctor / Status Check Ideas

### Tier 1 — Build in `adi_s doctor` (Epic 12)
- **Green:** Shopify reachable, ≥22 Itzik products published, site URL returns 200, last run < 30 days old
- **Yellow:** Drafts exist, enhance preview waiting, API slow but working
- **Red:** Shopify auth failed, zero published products, site down, last push failed

### Tier 2 — Doctor report sections (plain English)
1. "Can I reach Shopify?" — yes/no
2. "How many works are live vs draft?" — numbers
3. "Is the website responding?" — yes/no + URL
4. "When did adi_s last run?" — date
5. "Anything waiting for your decision?" — inbox count

### Tier 3 — Later enhancements
- Email or phone notification only on **red**
- Monday digest markdown file in `outputs/_inbox/weekly-status.md`
- Compare Shopify product count vs what the website shows

---

## What to Build Next (after this week)

| Priority | What | Who |
|----------|------|-----|
| 1 | `adi_s doctor` | Dev |
| 2 | Decision inbox | Dev |
| 3 | Folder watch (notify only) | Dev |
| 4 | `adi_s reconcile` | Dev |
| 5 | Scheduled enhance preview | Dev + your Task Scheduler |

---

## Session Close

Adi's north star: **upload art → approve → everything else runs.** This week's focus is **go live** (items 1–3); **peace of mind** starts with manual weekly check (4) and doctor build (5).
