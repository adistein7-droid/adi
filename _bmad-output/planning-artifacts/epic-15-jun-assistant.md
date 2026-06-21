# Epic 15 — Jun Store Assistant (BMAD)

**Status:** in-progress (foundation shipped 2026-06-12)  
**Operator:** Adi  
**Depends on:** adi_s core (Epics 1–9), Epic 12 doctor  
**Does not replace:** guzmmelier-site, Supabase certificates, adi_s push/enhance flows

---

## Goal

**Jun** is the daily command-center layer on top of adi_s:

> “Jun, what needs my attention today?”

Approval-first: read, suggest, draft — never auto-publish products, prices, or customer replies.

---

## Stories (Phase 1 foundation)

| ID | Story | Status |
|----|-------|--------|
| 15.1 | Shopify `listRecentOrders` + `read_orders` scope doc | done |
| 15.2 | `adi_s jun brief` — daily markdown report + `outputs/jun/inbox.md` | done |
| 15.3 | Knowledge base `inputs/jun/knowledge/` + `adi_s jun faq` | done |
| 15.4 | Order flag rules (high value, international, aging, risk) | done |
| 15.5 | Unit tests (flags, brief, faq) | done |
| 15.6 | `adi_s jun test-orders` smoke command | done |
| 15.7 | Product intake conversational flow (`jun intake`) | backlog |
| 15.8 | Weekly ideas scout (`jun ideas`) | backlog |
| 15.9 | Windows Task Scheduler morning brief | backlog |
| 15.10 | Formal approval queue UI / email digest | backlog |

---

## Architecture

```
adi_s jun brief | faq | test-orders
        ↓
src/jun/*  (brief, knowledge, order-flags)
        ↓
ShopifyClient.listRecentOrders()  [read-only]
        ↓
outputs/jun/brief-YYYY-MM-DD.md
outputs/jun/inbox.md
```

Jun **extends** adi_s; it does not fork the site or Shopify catalog writes.

---

## Safety rules (non-negotiable)

1. No auto-publish products or price changes  
2. No auto-reply to customers (FAQ is suggest-only)  
3. High-confidence FAQ still shows `needsApproval` unless confidence is `high` and operator policy allows  
4. All briefs labeled “nothing executed automatically”

---

## Required Shopify scope

Add to custom Admin app: **`read_orders`**  
Regenerate `SHOPIFY_ADMIN_API_ACCESS_TOKEN` after scope change.

---

## Commands

```bash
adi_s jun brief              # daily report
adi_s jun test-orders        # verify read_orders scope
adi_s jun faq "question?"    # FAQ suggest from knowledge base
```

See `docs/jun-operator-guide.md` for operator runbook.
