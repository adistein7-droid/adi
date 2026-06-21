# Site assets — non-product images (hero, portrait, exhibitions)

**For Adi:** drop pictures here, run one command, live site updates — **no Hostinger redeploy**.

---

## Your workflow

### 1. Drop files in `inputs/site/`

| You add | What changes on the site |
|---------|--------------------------|
| `artist-portrait.jpg` | Artist photo on homepage + `/artists/itzik-mevorah` |
| `hero.jpg` | Homepage hero (once site reads `adi_s.home_hero`) |
| `exhibition-banner.jpg` + `exhibition.json` | Events / “viewing room” block (once site reads metafield) |

Copy `exhibition.example.json` → `exhibition.json` and edit title/dates.

Set `"active": false` in `exhibition.json` to hide a show without deleting images.

### 2. Tell Cursor or run the command

```bash
node --env-file=.env scripts/upload-site-assets.mjs --apply
```

Or in chat: **“upload site assets”**

### 3. Refresh the site

Portrait works **immediately** (Shopify collection image).

Hero + exhibition need a one-time site code update in `guzmmelier-site` to read the new metafields (Cursor task on the `staging` branch).

---

## What stays separate

| Content | Where it lives |
|---------|----------------|
| **Product photos** | `inputs/<artist>/products/…` → `adi_s push` |
| **Copy / SEO** | `adi_s enhance` |
| **Site chrome** (hero, portrait, exhibition) | `inputs/site/` → `upload-site-assets.mjs` |

---

## Shopify fields used

| Field | Type | Storefront |
|-------|------|------------|
| Collection `image` | native | ✓ artist portrait |
| `adi_s.home_hero` | JSON `{ url, altText, linkPath }` | ✓ |
| `adi_s.home_curation` | JSON `{ heroHandle, featuredHandles[], mix? }` | ✓ homepage grid + hero |

---

## Example messages to Cursor

- *“Upload site assets — I dropped a new hero and exhibition.json”*
- *“New exhibition starts June 15 — update exhibition.json and upload”*
- *“Turn off the exhibition banner”* → set `"active": false`, re-run upload

---

## Backlog (site repo)

Update `guzmmelier-site` `Home.tsx` to prefer `adi_s.home_hero` over first product image.

Update `Events.tsx` to read `adi_s.current_exhibition` when `active: true`.

Epic 13: optional `adi_s site` CLI alias for the same script.
