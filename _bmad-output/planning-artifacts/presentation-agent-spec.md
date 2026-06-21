# Presentation Agent — UX Design Brief (Epic 16)

**Status:** Implemented — 2026-06-15  
**Methodology:** BMAD Create UX Design (visual foundation → UX patterns → implementation handoff)  
**Replaces:** Lovable prompt workflow for site layout decisions

---

## Purpose

After Lovable was removed, the live site (`guzmmelier-site`) lost a systematic way to decide **how each artist page should be structured**. The Presentation Agent fills that gap:

- **Input:** Research report + product folders + `config/design-system.yaml`
- **Output:** `presentation_brief.json` + `presentation-brief.md` (Cursor handoff)
- **Does not:** Write copy, Shopify payloads, or React code

---

## Pipeline position

```
validate → Research → Presentation → Content → QA → Executor → Render
```

Presentation runs **after** Research (needs mood, visual style, imagery candidates) and **before** Content (copy remains independent).

---

## Artifacts

| File | Consumer |
|------|----------|
| `presentation_brief.json` | Structured spec; future site automation |
| `presentation-brief.md` | Adi / Cursor on `guzmmelier-site` `staging` branch |
| `guzmmelier-site/docs/design-system.md` | Canonical human-readable design system |
| `config/design-system.yaml` | Machine-readable contract for the agent |

---

## Artist page tiers (from design system)

| Tier | Component | When |
|------|-----------|------|
| A — standard | `ArtistDetailGeneric` | Flat catalog |
| B — series | `ArtistDetailSeries` (to build) | ≥2 named series |
| C — branded | `ArtistDetail` bespoke | Flagship only (Itzik) |

---

## BMAD alignment

| BMAD step | Presentation Agent field |
|-----------|-------------------------|
| Visual foundation | `colorAndMood`, `imageryRules` |
| Core experience | `layoutArchitecture` |
| UX patterns | `commerceUX`, `collectionPresentation` |
| Component strategy | `implementationHandoff.componentsToCreateOrExtend` |
| Handoff | `implementationHandoff.cursorBrief`, `stagingChecklist` |

---

## Operator workflow

1. `adi_s run inputs/<artist>/`
2. Open `presentation-brief.md` in run output folder
3. Paste into Cursor on `guzmmelier-site` → implement on `staging`
4. Review `staging.guzmmelier.com/artists/<slug>`
5. Merge `staging` → `main` when approved

Copy and Shopify are handled by existing agents (`push`, `publish-artist-headless.mjs`).

---

## Code map

| Path | Role |
|------|------|
| `src/agents/presentation.ts` | Agent descriptor (+ `web_search`) |
| `src/schemas/presentation.ts` | Zod input/output schemas |
| `prompts/presentation.md` | Agent instructions |
| `src/pipeline/build-presentation-input.ts` | Input assembly |
| `src/presentation/write-brief-markdown.ts` | Markdown renderer |
| `config/design-system.yaml` | Locked design contract |

---

## Future (deferred)

- Feed presentation brief into `preview.html` render for richer local preview
- `adi_s site-brief <run-dir>` CLI to print handoff only
- Presentation QA gate (warn if tier conflicts with product `group` data)
