# Itzik Mevorah — Shopify collection model (locked)

**Updated:** 2026-06-12  
**Operator guide** for Guzmmelier Storefront wiring.

---

## Collection model

| Role | Title | Handle |
|------|--------|--------|
| **Main artist** | Itzik Mevorah | `itzik-mevorah` |
| **Series 1** | One Line | `itzik-mevorah-one-line` |
| **Series 2** | Color Portrait | `itzik-mevorah-color-portrait` |
| **Series 3** | TubeFace | `itzik-mevorah-tubeface` |

Every **live** work is in **Itzik Mevorah** plus **exactly one** series collection.

**Ignore / delete** old names: Neo Pop, Line Art, Popi, `neo-pop-1` duplicates, `tubeface-1`, etc.

---

## Part 1 — Delete 3 test drafts

Remove these draft products (not needed on the live site):

- Pop.i — Delft Blue  
- Pop.i — Iridescent  
- The Fly (Neo-Pop Work)

**Admin:** Products → Draft → select → Delete.

**Or run:** `node --env-file=.env scripts/reorganize-itzik-collections.mjs --apply` (includes draft deletion).

---

## Part 2 — Rename series collections

Rename **in place** (keeps product links):

| Old handle | New title | New handle |
|------------|-----------|------------|
| `itzik-mevorah-line-art` | One Line | `itzik-mevorah-one-line` |
| `itzik-mevorah-neo-pop` | Color Portrait | `itzik-mevorah-color-portrait` |
| `itzik-mevorah-popi` | TubeFace | `itzik-mevorah-tubeface` |

Each series + **Itzik Mevorah** → **Publishing → Online Store** on.

Delete empty junk: `tubeface-1`, `frontpage` (if unused), any `neo-pop-1` / `popi-1` duplicates.

---

## Part 3 — Product sorting

| Work type | Collections |
|-----------|-------------|
| One-line / line drawing | Itzik Mevorah + One Line |
| Color pop portrait | Itzik Mevorah + Color Portrait |
| TubeFace sculpture | Itzik Mevorah + TubeFace |

---

## Part 4 — Artist collection metafields

On **Itzik Mevorah** (`itzik-mevorah`):

| Metafield | Value |
|-----------|--------|
| `adi_s.is_artist` | `true` |
| `adi_s.short_bio` | Itzhaq "Itzik" Mevorah (b. 1971, Tel Aviv) is a Tel Aviv-based artist who works across painting and sculpture, defining his visual language as Neo-Pop. He studied at the Avni Institute of Art and Design in Tel Aviv, graduating in 1999, and has exhibited internationally including at Art Miami, Art Context Miami, Carel Gallery Dubai, and the India Art Fair. |

Portrait image: upload to collection when available.

---

## Part 5 — Site code (after Shopify cleanup)

Edit **`guzmmelier-site`** in Cursor — series tabs/filters for Itzik should use exactly:

- One Line (`itzik-mevorah-one-line`)
- Color Portrait (`itzik-mevorah-color-portrait`)
- TubeFace (`itzik-mevorah-tubeface`)

Remove references to Neo Pop, Line Art, Popi. Main artist handle stays `itzik-mevorah`. Push to `staging` → review → merge to `main`.

> Site base was scaffolded in Lovable once and exported to Git; all layout changes are normal commits now.

---

## Checklist

- [ ] Delete 3 test drafts  
- [ ] Rename 3 series collections  
- [ ] Publish Itzik Mevorah + 3 series to Online Store  
- [ ] Delete junk collections  
- [ ] Each live product → Itzik Mevorah + one series  
- [ ] Set `is_artist` + `short_bio` on Itzik Mevorah  
- [ ] Update Itzik series UI in `guzmmelier-site` (Part 5)  
- [ ] Verify on staging / live site  

---

## Automation

```bash
node --env-file=.env scripts/reorganize-itzik-collections.mjs --dry-run
node --env-file=.env scripts/reorganize-itzik-collections.mjs --apply
```
