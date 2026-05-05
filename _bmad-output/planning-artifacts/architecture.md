---
stepsCompleted: [1, 2]
inputDocuments:
  - product-brief-adi_s.md
  - prd.md
  - implementation-readiness-report-2026-05-05.md
workflowType: 'architecture'
project_name: 'adi_s'
user_name: 'Mark'
date: '2026-05-05'
---

# Architecture Decision Document

_This document builds collaboratively through step-by-step discovery. Sections are appended as we work through each architectural decision together._

## Project Context Analysis

### Requirements Overview

**Functional Requirements:** 52 FRs across 8 capability areas (Input Management, Research, Content, QA, Execution & Output, Shopify Integration, CLI, Workflow Orchestration). The architecture must support a sequential 4-agent content pipeline (Research → Content → QA → Executor) with an explicit two-phase command model: `run` (pure local, AI-only, no external side effects), `push` (Shopify integration only), and `validate` (preflight, no AI tokens). Filesystem-as-contract: each agent persists structured output before the next runs; the run directory IS the pipeline state, and `push` reads from it. Per-product purchase mode (priced vs. contact-for-price) propagates through every stage. Visual direction override regenerates only the Executor's preview + Lovable prompt without re-running upstream agents.

**Non-Functional Requirements:**
- *Data integrity:* Disk-first between agents, append-only run directories, deterministic re-runs (within model variance), no in-memory-only state. Drives an explicit run-context abstraction.
- *Maintainability:* Agent prompts, brand rules, and Shopify field mappings must be configurable data files, not hardcoded. Each agent must be independently testable with mock I/O. Required because development is fully AI-assisted via BMAD.
- *Security:* Credentials loaded only from `.env` / environment variables. Secrets must never appear in outputs, logs, or generated payloads. `.env` in `.gitignore` by default.
- *Integration reliability:* Shopify rate-limit handling with backoff, intermediate persistence so external failures don't lose upstream work, isolated failure domains between AI calls and Shopify calls, retryable persisted payloads.

**Scale & Complexity:**
- Single user, no multi-tenancy, no authentication, no real-time, no compliance/regulatory requirements.
- Complexity is low overall but concentrated in: (a) AI orchestration design and inter-agent contracts, (b) Shopify metadata correctness (custom metafields, collection assignment, contact-for-price encoding).
- Primary domain: CLI tool / backend orchestration with one external write integration (Shopify Admin API) and one human-handoff output (Lovable prompt + HTML preview).
- Complexity level: low (medium in the two pockets above).
- Estimated architectural components: ~10–12 — CLI dispatcher, input parser/validator, run-context persistence, pipeline orchestrator, four agent modules, Shopify client, AI model adapter, config/secrets loader, progress/logger.

### Technical Constraints & Dependencies

- **Hard fact/inference separation:** The system must never invent prices, materials, dimensions, edition counts, biography details, exhibitions, press, awards, or gallery history. Confirmed facts (Mark's input) and inferred positioning (Research output) must be distinguishable in the data model so QA can validate each appropriately.
- **Run/push separation:** `run` never touches external systems. Shopify push is always an explicit, separate command that reads from persisted payloads — not from memory.
- **Publishing safety:** Shopify products created as drafts only. No auto-publishing. Lovable receives a prompt + preview, never direct programmatic edits to the live site (MS1 scope).
- **Contact-for-price is not a Shopify primitive:** Architecture must define an explicit encoding (price representation + tag/metafield + CTA signal consumed by the Lovable prompt) and propagate it through Content, QA, Executor, and Shopify push.
- **Local output structure is fixed:** `/outputs/{artist_slug}/{run_id}/` containing `research_report.json`, `content_package.json`, `qa_report.json`, `shopify_payloads.json`, `lovable_prompt.md`, `preview.html`, `run_log.md`. Append-only — never modified or deleted.
- **Idempotency:** Stable local product identifiers (`artist_slug` + `product_slug`); duplicate detection before Shopify create; `push` re-runs against persisted payloads without re-running AI.
- **Exit codes are part of the contract:** 0 success, 1 validation failure, 2 QA blocked, 3 push failure. Architecture must propagate failure categories cleanly.
- **Lovable integration is prompt-only for MS1:** No GitHub/Lovable API direct integration. Future consideration unless trivially simple to add.
- **Long-running CLI is acceptable:** No need for shell completion or interactive prompts in MS1; progress lines + final review summary suffice.
- **Image handling:** Product-image mapping is provided by directory structure, never inferred. System validates readability/format only.

### Cross-Cutting Concerns Identified

- **Inter-agent schema contracts** — every agent's output is another's input; needs versioned, validated JSON schemas with explicit fact-vs-inference tagging carried end-to-end.
- **AI model invocation abstraction** — used by all four agents; isolates model choice (and future swaps) from agent logic; provides a single mock surface for tests.
- **Run context & filesystem layout** — referenced by every stage and by `push`; drives idempotency, retry, and inspection.
- **Configuration & secrets loading** — `.env` + config file + brand rules + per-agent prompt templates; consumed by every external call and every agent.
- **Brand rules and prompt templates as data files** — required for QA Agent gate behavior and for adjusting tone without code changes; defines the maintainability story.
- **Idempotency keys** — `(artist_slug, product_slug, run_id)` used by both Shopify duplicate detection and run directory naming.
- **Error taxonomy & exit codes** — validation / QA-blocked / push-failure / config-missing categories propagated from internal modules to CLI exit codes.
- **Progress reporting & structured logging** — emitted by every stage; must be human-readable, must exclude secrets, must persist to `run_log.md`.
- **Per-product purchase mode** — must thread through input → content → QA → Shopify payload → Lovable prompt without losing per-product state.

### Open Architectural Questions (To Be Decided in Subsequent Steps)

- Language/runtime selection and AI SDK choice (PRD is implementation-agnostic by design).
- Input directory schema (folder/file naming convention).
- Brand rules location and schema (file format consumed by the QA Agent and tone-aware Content Agent).
- Per-agent model selection (single shared model vs. specialized models per role).
- Preview rendering approach (static HTML template vs. lightweight UI framework).
