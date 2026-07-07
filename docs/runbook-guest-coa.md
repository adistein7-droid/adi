# Runbook: issue a COA for a GUEST buyer (manual, ad-week procedure)

**Why this exists:** the order webhook auto-issues Certificates of Authenticity
for buyers with a collector account. Guest buyers get skipped (the fix is coded
but undeployable until the post-ad-week Lovable Cloud → Supabase migration).
Until then, every guest sale needs this 5-minute manual procedure.

**How to spot a guest sale:** open the order in Shopify Admin → Orders. If the
customer section shows no matching collector account on the site, or the
certificate did NOT appear in the "Recently issued" list at
guzmmelier.com/admin/certificates within a few minutes of payment → treat it as
a guest sale.

---

## Step 1 — Invite the buyer to create a collector account

The admin form only issues to a registered account (it looks up the email in
profiles). Send the buyer this (adjust language to the order's locale):

> Thank you for acquiring "<artwork title>" from Guzmmelier. Every work we
> place ships with a signed Certificate of Authenticity, recorded to your
> private collector account. To receive yours, please create your account at
> https://guzmmelier.com/auth **using this same email address** — it takes
> under a minute. Your certificate will then appear at
> https://guzmmelier.com/account.

Wait for them to register (you can check /admin/collectors).

## Step 2 — (LIMITED EDITIONS ONLY) claim the edition number properly

Do NOT invent/type the next edition number from memory — the automatic system
uses an atomic counter, and a hand-typed number can collide with a future
automatic certificate.

1. Open lovable.dev → Guzmmelier Gallery Hub → Cloud → SQL editor
2. Run (replace the handle):
   `select claim_next_edition_number('<shopify-product-handle>');`
3. Use the number it returns as the Edition number in Step 3.

One-of-a-kind / open works: skip this step entirely.

## Step 3 — Issue the certificate

Go to **guzmmelier.com/admin/certificates** (logged in as admin) and fill:

| Field | Where to get it |
|---|---|
| Collector email * | The order's email (must now match their new account) |
| Collector name | Ship-to name on the order (optional override) |
| Artwork title * | Order line item title |
| Artwork handle | The product URL slug (guzmmelier.com/works/**this-part**) |
| Artist | Product vendor (Itzik Mevorah / Gil Ezra / …) |
| Medium / Dimensions | Product page or `adi_s.medium` / `adi_s.dimensions` metafields |
| Year | Product description if stated — leave blank if unknown |
| Limited edition + numbers | Edition number from Step 2; total from the product's edition info |
| Order reference | Shopify order number (e.g. #1042) — always fill this |
| Internal notes | "Manual guest issuance — webhook skipped" |

Click **Issue certificate**. Success toast shows the GZM-… number.

## Step 4 — Verify + close the loop

1. The certificate appears at the top of "Recently issued" on the same page.
2. Optional courtesy reply: "Your Certificate of Authenticity (GZM-…) is now
   in your collector account at guzmmelier.com/account."

---

**Gotchas**
- One certificate per unit: if the order has quantity 2 of the same work,
  issue twice (repeat Steps 2–3 per unit).
- If the buyer never registers: the COA cannot be recorded to an account.
  Chase once after 2–3 days; the physical signed certificate still ships with
  the work either way.
- Never issue before payment is captured (check the order is Paid, not just
  Authorized).
- This whole runbook dies at Phase 3 (Lovable → Supabase migration deploys the
  guest-COA webhook fix). Delete it then.
