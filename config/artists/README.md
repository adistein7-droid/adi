# Artist catalog configs

One YAML file per artist — the **single contract** between adi_s inputs, Shopify operator scripts, and guzmmelier-site integration.

| File | Purpose |
|------|---------|
| `_template.yaml` | Copy when onboarding a new artist |
| `gil-ezra.yaml` | Reference implementation (Tier C, four series) |

**Playbook:** [`docs/artist-onboarding-playbook.md`](../docs/artist-onboarding-playbook.md)

**After `adi_s push`:**

```bash
node --env-file=.env scripts/onboard-artist.mjs <handle> --apply
```
