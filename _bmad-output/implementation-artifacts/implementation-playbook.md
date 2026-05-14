# adi_s — Implementation Playbook

**Created:** 2026-05-14
**Owner:** Mark
**Purpose:** Baked-in instructions for dev agent sessions implementing the adi_s project.

## Context

The planning phase is complete. All artifacts are thorough and implementation-ready:

- **Architecture:** `_bmad-output/planning-artifacts/architecture.md` — 1700 lines, 8 locked decisions, implementation sketches, code samples, exact type signatures, worked examples for every pattern.
- **Epics & Stories:** `_bmad-output/planning-artifacts/epics.md` — 8 epics, 35 stories with acceptance criteria and FR/AR traceability.
- **PRD:** `_bmad-output/planning-artifacts/prd.md` — 52 FRs, NFRs, user journeys.
- **Sprint Status:** `_bmad-output/implementation-artifacts/sprint-status.yaml` — tracks progress.

## Approach: Epic-by-Epic, No Story Files

**Do NOT create individual story files.** The architecture document contains everything a dev agent needs — schemas, code samples, file paths, configuration patterns. Story files would be redundant ceremony.

**Implement epic by epic** directly from the architecture and epics docs. Update `sprint-status.yaml` as you go (mark stories and epics in-progress/done).

## Implementation Batches (6 sessions)

| Batch | Epics | What to Build | Pause After? |
|-------|-------|---------------|-------------|
| **1** | Epic 1 + Epic 2 | Project scaffold (Commander CLI, toolchain, repo layout, credential contract) + input parsing and validation | Yes — Mark reviews foundation |
| **2** | Epic 3 | Research agent: schemas, generic `runAgent`, prompt template engine, persistence | Yes — first real agent, pattern established |
| **3** | Epic 4 + Epic 5 | Content agent (brand rules, schemas, prompts) + QA agent (evaluations, orchestrator gate) | Yes — content pipeline complete |
| **4** | Epic 6 | Executor payloads, render pipeline (preview.html + lovable_prompt.md), standalone render command | Yes — local output pack reviewable |
| **5** | Epic 7 | ShopifyClient interface + fakes, draft create, image uploads, collections, idempotency | Yes — external integration needs care |
| **6** | Epic 8 | Orchestrated run/validate/push wiring, Logger, final summary, exit codes, retry | Yes — everything connected |

## Per-Session Instructions

When starting a batch, the dev agent should:

1. **Read the architecture** (`_bmad-output/planning-artifacts/architecture.md`) — this is the source of truth for every implementation decision, pattern, and code sample.
2. **Read the epics** (`_bmad-output/planning-artifacts/epics.md`) — for acceptance criteria and FR coverage of the stories in the current batch.
3. **Read sprint status** (`_bmad-output/implementation-artifacts/sprint-status.yaml`) — to know what's done and what's next.
4. **Read existing source code** if prior batches have been implemented — understand what's already built before adding to it.
5. **Implement all stories in the batch** sequentially, following the architecture's patterns exactly.
6. **Run `npm run build`, `npm test`, `npm run lint`** after implementation — all must pass.
7. **Update sprint-status.yaml** — mark completed stories as `done`, mark epic as `done` when all its stories are complete.
8. **Commit the work** with a clear commit message summarizing the epic(s) implemented.

## Critical Architecture Rules (Non-Negotiable)

These are scattered across the architecture doc but are the most common LLM-dev mistakes to prevent:

- **ESM only.** `"type": "module"`, `.js` extensions in all imports, no `require()`, no `.cjs`. [AR4]
- **No barrel files.** No `index.ts` re-exports. Direct imports from concrete files. [AR33]
- **No dotenv.** Use Node 24 native `--env-file=.env`. [AR3]
- **Zod v4 import path.** Always `import { z } from 'zod/v4'` — never `from 'zod'`. [Decision 1.1 #3]
- **`nullableOptional()` helper.** Bare `.optional()` is BANNED in `src/schemas/`. [AR7]
- **OpenAI Responses API.** Use `client.responses.parse()` + `zodTextFormat()`. NOT Chat Completions. [Decision 1.1 #2]
- **No template library.** Bespoke `{{var}}` substitution for prompts. Tagged template literals for render. [Decision 3, Decision 5]
- **Atomic file writes.** All persistence goes through `PersistenceClient`. Temp file + rename. [Decision 1.3]
- **Append-only run dirs.** Never modify or delete a previous run's outputs. [AR13]
- **Drafts only.** Shopify products created as `status: DRAFT` always. [AR18]
- **Single model config.** Model string from `config.models.default`, never hardcoded in agent files. [Decision 1.4]
- **No class hierarchies for agents.** Descriptor + generic runner pattern only. [Decision 1.1 #1]

## Open Decisions (Need Mark's Input)

These must be resolved before their respective stories are implemented:

- **AR35 (Story 8.7):** Per-step retry — defer to MS1b OR add `--resume-from` flag now. Mark's call.
- **Brand rules content:** The sample `config/brand-rules.yaml` in Decision 3 is a starting point. Mark refines during Epic 4 integration.

## Communication Style

- **Minimize checkpoints.** Only ask Mark questions when genuinely blocked.
- **No stop-and-ask at every story boundary.** Implement the full batch, then present results.
- **If something is ambiguous but the architecture has a reasonable interpretation, go with it.** Flag the assumption in a commit message or code comment if needed.
