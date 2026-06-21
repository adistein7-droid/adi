# Jun — operator guide

**Jun** is your daily store assistant inside adi_s. It reads Shopify, surfaces what needs attention, and suggests FAQ answers — **never** publishes or emails customers without you.

---

## Quick start

```powershell
cd c:\PlayGround\adi-main\adi-main
npm run build

# Morning command center
node --env-file=.env dist/main.js jun brief

# Or during development
npm run dev -- jun brief
```

---

## Commands

| Command | What it does |
|---------|----------------|
| `adi_s jun brief` | Orders + catalog + approval queue → `outputs/jun/brief-YYYY-MM-DD.md` |
| `adi_s jun test-orders` | Verify Admin token can read orders |
| `adi_s jun faq "…"` | Suggest answer from `inputs/jun/knowledge/` |

Exit codes: `jun faq` returns **2** when confidence is not high (review before sending to a customer).

---

## One-time: enable order reads

1. Shopify Admin → **Settings → Apps** → your custom app  
2. Add scope: **`read_orders`**  
3. Regenerate Admin API token → update `SHOPIFY_ADMIN_API_ACCESS_TOKEN` in `.env`  
4. Run: `adi_s jun test-orders`

---

## Knowledge base

Add markdown files to `inputs/jun/knowledge/`:

- `shipping.md`
- `inquire-vs-buy.md`
- `returns-and-coa.md`

Jun matches customer questions by keyword overlap (MVP). Low confidence → you decide.

---

## Approval queue

Jun brief lists:

- Enhance previews in `outputs/_enhance/` (review before `--apply`)
- Latest pipeline runs (push drafts if needed)
- Draft product count in Shopify

**Jun never runs `push`, `enhance --apply`, or site deploy for you.**

---

## Daily automation (optional later)

Windows Task Scheduler:

```text
Program: node
Args: --env-file=c:\PlayGround\adi-main\adi-main\.env c:\PlayGround\adi-main\adi-main\dist\main.js jun brief
Schedule: 8:00 AM daily
```

---

## BMAD tracking

Epic 15: `_bmad-output/planning-artifacts/epic-15-jun-assistant.md`
