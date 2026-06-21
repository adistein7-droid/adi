---
stepsCompleted: [1, 2, 3, 4]
inputDocuments:
  - product-brief-adi_s.md
  - prd.md
  - architecture.md
  - implementation-readiness-report-2026-05-05.md
project_name: 'adi_s'
user_name: 'Adi'
date: '2026-05-09'
---

> **Amendment — June 2026:** Lovable workflow removed. Site base was Lovable scaffold → Git export. Render = `preview.html` only. **Presentation Agent** (Research → Presentation → Content) emits `presentation-brief.md` for guzmmelier-site UX. See `docs/platform-architecture.md` and `_bmad-output/planning-artifacts/presentation-agent-spec.md`.

# adi_s — Epic Breakdown

## Overview

This document provides the complete epic and story breakdown for `adi_s`, decomposing requirements from the PRD and Architecture into implementable stories. No UX Design document exists — `adi_s` is a CLI tool whose only "UI" surface (the `preview.html` template and CLI output formatting) is fully specified inside the architecture (Decisions 4 and 5).

## Requirements Inventory

### Functional Requirements

#### Input Management

- **FR1:** The system can parse a structured input directory containing artist metadata, product folders, and product notes
- **FR2:** The system can extract artist name, social/website links, and optional artist notes from the input directory
- **FR3:** The system can extract product name, images, and optional metadata (price, dimensions, material, purchase mode) per product from the input structure
- **FR4:** The system can validate that all required input fields are present before executing AI agents
- **FR5:** The system can validate that each product has at least one readable image in a supported format
- **FR6:** The system can report specific validation errors with actionable messages identifying which product and which field is missing

#### Research & Positioning

- **FR7:** The Research Agent can gather artist background information from provided social media links and web presence
- **FR8:** The Research Agent can identify the artist's visual style, techniques, and aesthetic language
- **FR9:** The Research Agent can define collector appeal angle and market positioning for the artist
- **FR10:** The Research Agent can recommend page mood, visual direction, and palette suggestions for the artist section
- **FR11:** The Research Agent can flag low-confidence findings when insufficient data is available, rather than fabricating information
- **FR12:** The Research Agent can distinguish between confirmed facts and inferred positioning in its output

#### Content Generation

- **FR13:** The Content Agent can generate an artist story and short biography in the gallery's premium voice
- **FR14:** The Content Agent can generate product titles that are premium, non-generic, and SEO-aware
- **FR15:** The Content Agent can generate product descriptions appropriate to purchase mode (accessibility/edition language for priced; exclusivity/collector language for contact-for-price)
- **FR16:** The Content Agent can generate SEO fields (meta titles, meta descriptions, tags) per product
- **FR17:** The Content Agent can generate CTA copy appropriate to purchase mode per product
- **FR18:** The Content Agent can output all content in a structured format with fields mapped to specific placement targets (Shopify fields, website sections)
- **FR19:** The Content Agent can write around missing product facts (dimensions, material, edition count) without fabricating them

#### Quality Assurance

- **FR20:** The QA Agent can evaluate content against brand tone standards (premium, non-generic)
- **FR21:** The QA Agent can detect fabricated facts (biography details, exhibitions, press coverage not supported by research)
- **FR22:** The QA Agent can verify structural completeness of Shopify field requirements
- **FR23:** The QA Agent can verify purchase mode and CTA consistency per product
- **FR24:** The QA Agent can return pass, warning, or blocked status per evaluation
- **FR25:** The QA Agent can provide actionable rejection reasons explaining each issue found
- **FR26:** The QA Agent can block downstream execution when status is blocked
- **FR27:** The QA Agent can surface warnings in the final review summary without blocking execution

#### Execution & Output

- **FR28:** The Executor can generate complete Shopify product payloads (title, description, vendor, type, tags, images, price/contact mode, metafields, collection assignment) and save them locally
- **FR29:** The Executor can generate a visual preview of the artist page section
- **FR30:** The Executor can generate a self-contained Lovable-ready AI prompt that produces the artist page when pasted into Lovable's chat
- **FR31:** The Executor can incorporate the Research Agent's visual direction into the preview and Lovable prompt
- **FR32:** Adi can override the visual direction and the Executor can regenerate only the preview and Lovable prompt without re-running upstream agents
- **FR33:** The Executor can save all outputs under a structured run directory with a unique run ID

#### Shopify Integration

- **FR34:** The system can create Shopify draft products via API with all required metadata
- **FR35:** The system can upload product images to Shopify in the correct order
- **FR36:** The system can assign products to an artist-specific collection
- **FR37:** The system can set correct purchase mode representation per product (priced vs. contact-for-price)
- **FR38:** The system can populate custom metafields (artist name, medium, dimensions, collector angle, edition info)
- **FR39:** The system can detect potential duplicate products (same artist/product slug) and warn before creating new drafts
- **FR40:** The system can persist Shopify payloads locally so that push can be retried without re-running the AI pipeline

#### CLI Interface

- **FR41:** Adi can run `adi_s run <input_dir>` to execute the full AI pipeline with all outputs saved locally and no external system changes
- **FR42:** Adi can run `adi_s push <output_dir>` to explicitly push persisted payloads to Shopify
- **FR43:** Adi can run `adi_s validate <input_dir>` to perform preflight checks without spending AI tokens
- **FR44:** The CLI can display human-readable progress lines showing agent status during execution
- **FR45:** The CLI can produce a final review summary showing pass/warning/blocked status, output paths, and issues
- **FR46:** The CLI can return meaningful exit codes (0 success, 1 validation failure, 2 QA blocked, 3 push failure)
- **FR47:** The CLI can load credentials from a `.env` file and fail early with a clear error if required credentials are missing

#### Workflow Orchestration

- **FR48:** The system can execute agents in sequence (Research → Content → QA → Executor) with each agent's output serving as the next agent's input
- **FR49:** The system can halt the pipeline and report to Adi when an agent cannot proceed (insufficient data, QA blocked)
- **FR50:** Adi can provide additional guidance or context and retry a failed agent step
- **FR51:** The system can persist intermediate outputs at each agent stage so any stage's work is inspectable
- **FR52:** The system can handle per-product purchase mode throughout the entire pipeline (input → content → QA → Shopify payload)

### NonFunctional Requirements

#### Security

- **NFR1:** API credentials (Shopify, AI APIs) must never appear in generated output files, logs, or committed code
- **NFR2:** Credentials are loaded exclusively from `.env` or environment variables
- **NFR3:** Generated Shopify payloads stored locally must not contain API keys or tokens
- **NFR4:** The `.env` file must be in `.gitignore` by default

#### Integration Reliability

- **NFR5:** Shopify API calls must handle rate limiting gracefully (backoff and retry, not crash)
- **NFR6:** AI API failures (timeout, rate limit, model unavailability) must not lose previously generated work — intermediate outputs are persisted before each external call
- **NFR7:** Network failures during Shopify push must result in clear error state with retryable payloads preserved
- **NFR8:** External API dependencies must be isolated so that one integration's failure does not corrupt another's output

#### Data Integrity

- **NFR9:** Once an agent completes its work, that output is persisted to disk before the next agent begins — no in-memory-only pipeline state
- **NFR10:** A crashed or interrupted run can be inspected: whatever completed is on disk in the run directory
- **NFR11:** Generated content must be deterministically reproducible from the same input + same AI model (within model variance) — no hidden state between runs
- **NFR12:** Run directories are append-only: the system never modifies or deletes a previous run's outputs

#### Maintainability

- **NFR13:** Each agent (Research, Content, QA, Executor) must be independently testable with mock inputs and verifiable outputs
- **NFR14:** Agent prompts and brand rules must be configurable without code changes (stored as files/templates, not hardcoded)
- **NFR15:** Adding a new Shopify metafield or adjusting brand tone rules should not require modifying agent orchestration logic

### Additional Requirements

Architecture-derived implementation requirements (locked across the 8 architectural decisions):

#### Project Foundation (from Architecture Step 3 — Starter Template)

- **AR1:** Bespoke Commander.js scaffold (no third-party starter). Initialization sequence is the first implementation story.
- **AR2:** Tech stack pins: Node 24 LTS, TypeScript 5.7+, Commander.js, Zod v4 (`zod/v4` import path), OpenAI SDK 6.x (Responses API), `@shopify/admin-api-client`, `yaml@2.8.4`, Vitest, ESLint v9 (flat config), Prettier, tsup.
- **AR3:** No `dotenv` package — Node 20+ native `--env-file=.env` is used.
- **AR4:** ESM-only project (`"type": "module"` in `package.json`); no CommonJS interop.

#### Agent Abstraction (Decision 1.1 + amendment)

- **AR5:** All four agents (Research, Content, QA, Executor) follow the descriptor + generic `runAgent` pattern. No class hierarchies, no per-agent scaffolding.
- **AR6:** OpenAI Responses API via `client.responses.parse(...)` + `zodTextFormat(...)`. No Chat Completions.
- **AR7:** All output schemas use `nullableOptional()` helper — bare `.optional()` is BANNED in `src/schemas/`. CI grep guard enforces this.
- **AR8:** Research Agent's descriptor sets `tools: [{ type: 'web_search' }]`; other agents leave `tools` unset.

#### Inter-Agent Schema Contracts (Decision 1.2 + amendment)

- **AR9:** Versioned, validated Zod schemas for every inter-agent boundary: `ResearchInputSchema`, `ResearchReportSchema` (incl. `designLanguageImagery`), `ContentInputSchema`, `ContentPackageSchema`, `QAInputSchema`, `QAReportSchema`, `ShopifyPayloadsSchema`.
- **AR10:** Hard fact/inference separation in schemas: `factSources` distinguishes `confirmedFacts` from `inferredAnalysis`. Carried end-to-end so QA can validate each appropriately.

#### Run Context & Persistence (Decision 1.3)

- **AR11:** `PersistenceClient` provides atomic write helpers (`writeJson`, `writeText`, `writeBinary`, `readJson`). All artifact writes use temp-file + rename pattern.
- **AR12:** Run directory naming: `outputs/<artist-slug>/run_<YYYYMMDD>_<HHMMSS>_<xxxx>/`.
- **AR13:** Append-only contract: no run dir or file is ever modified after written. Re-runs create new run dirs; visual-direction overrides go to `renders/<render_id>/` subdirs.
- **AR14:** `manifest.json` records `agentExecutions[]`, `pushExecution`, `renders[]` for full audit trail.

#### Per-Agent Model Selection (Decision 1.4)

- **AR15:** Models pinned per-agent via descriptor `model` field; allows cheaper model for QA Agent (e.g., `gpt-4.1-mini`) while Research/Content use `gpt-5.5-medium`.

#### Shopify Integration (Decision 2)

- **AR16:** `ShopifyClient` interface — only Shopify dependency surface. Implementations: `ShopifyClientImpl` (real) and `InMemoryShopifyClient` (tests).
- **AR17:** Idempotent push via `productByIdentifier` lookup against `adi_s.product_slug` metafield + `push_log.json` per-product status tracking.
- **AR18:** Drafts-only structurally enforced (`status: DRAFT` constant in wrapper; no path to publish).
- **AR19:** Single image upload path: local file → `stagedUploadsCreate` → POST to signed URL → `productCreate` with `media[].originalSource`.
- **AR20:** API version pinned in code, config, and manifest — no silent drift.
- **AR21:** Per-product failure tolerance: one product `failed` does NOT halt the push; subsequent products attempted.

#### Configuration Files (Decision 3)

- **AR22:** Brand rules at `config/brand-rules.yaml`, Zod-validated on load via `loadBrandRules()`. Schema includes `version`, `voice`, `claims`, optional `preview` overrides.
- **AR23:** Prompt templates at `prompts/<agent_name>.md`, interpolated by bespoke `{{var}}` substitution utility in `src/prompts/render.ts`. No template library. Throws `PromptRenderError` on missing variable (zero-token failure).
- **AR24:** `BrandRules` flows to Content Agent + QA Agent + Render step only (NOT Research, NOT Executor).

#### Logging + Errors (Decision 4)

- **AR25:** Custom `Logger` class (~50 LOC) writes to BOTH stdout AND active run dir's `run_log.md`. Adidown bullet line format: `- HH:MM:SS [LEVEL] [stage] message (key=value)`.
- **AR26:** Secret redaction at the Logger emission seam, sourced from loaded `.env` values ≥8 chars.
- **AR27:** Top-level CLI catch in `src/cli/main.ts` calls `mapErrorToExitCode(error)`. Exit codes: `0` success, `1` validation/config, `2` QA blocked (orchestrator-driven, not exception), `3` push failure.

#### Render Step (Decision 5)

- **AR28:** Pure-function `render()` in `src/render/render.ts` produces three artifacts: `preview.html` (self-contained, base64-embedded product images), `lovable_prompt.md`, `lovable_references/<ordinal>_<type>.<ext>`.
- **AR29:** Render step runs inline at end of `adi_s run` AND standalone via `adi_s render <run_dir>` (FR32 satisfied without re-running agents).
- **AR30:** Design-language reference images selected from Research Agent's `designLanguageImagery` candidates: top 3, type-diversified (portrait + studio + work_in_situ when present), downloaded locally and embedded in `lovable_prompt.md` with citation footnotes.
- **AR31:** Render failures to obtain reference imagery never block output — text-only Lovable prompt is always produced.

#### Project Structure (Architecture Step 6)

- **AR32:** Source layout per the Project Structure section of `architecture.md`: `src/cli/`, `src/agents/`, `src/runner/`, `src/schemas/`, `src/persistence/`, `src/shopify/`, `src/render/`, `src/prompts/`, `src/config/`, `src/logging/`, `src/errors/`. Top-level: `prompts/`, `config/`, `inputs/` (gitignored), `outputs/` (gitignored), `tests/`, `docs/`.
- **AR33:** No barrel files (`index.ts` re-exports). Direct imports from concrete files.

#### Validation Gaps to Resolve During Implementation

- **AR34 (FR45 partial):** `renderFinalSummary()` function is needed to emit a structured end-of-run summary to stdout. Sample format provided in `architecture.md` Step 7. Covered by Epic 8 (CLI & orchestration).
- **AR35 (FR50 partial):** Per-step retry mechanism is partially covered (whole-run re-runs work; per-step does not). Open question: defer to MS1b OR add `adi_s run --resume-from <step>` flag now. Needs Adi decision before story is written.

### UX Design Requirements

_None — `adi_s` is a CLI tool with no UI layer. Visual artifacts (`preview.html`, `lovable_prompt.md`) are fully specified in Architecture Decision 5._

### FR Coverage Map

| FR | Epic | Story (primary) |
|----|------|-----------------|
| FR1 | Epic 2 | 2.1 |
| FR2 | Epic 2 | 2.1 |
| FR3 | Epic 2 | 2.1 |
| FR4 | Epic 2 | 2.2 |
| FR5 | Epic 2 | 2.2 |
| FR6 | Epic 2 | 2.2 |
| FR7 | Epic 3 | 3.3 |
| FR8 | Epic 3 | 3.3 |
| FR9 | Epic 3 | 3.3 |
| FR10 | Epic 3 | 3.3 |
| FR11 | Epic 3 | 3.3 |
| FR12 | Epic 3 | 3.2 |
| FR13 | Epic 4 | 4.3 |
| FR14 | Epic 4 | 4.3 |
| FR15 | Epic 4 | 4.3 |
| FR16 | Epic 4 | 4.3 |
| FR17 | Epic 4 | 4.3 |
| FR18 | Epic 4 | 4.3 |
| FR19 | Epic 4 | 4.3 |
| FR20 | Epic 5 | 5.2 |
| FR21 | Epic 5 | 5.2 |
| FR22 | Epic 5 | 5.2 |
| FR23 | Epic 5 | 5.2 |
| FR24 | Epic 5 | 5.2 |
| FR25 | Epic 5 | 5.2 |
| FR26 | Epic 5 | 5.3 |
| FR27 | Epic 5 | 5.3 |
| FR28 | Epic 6 | 6.2 |
| FR29 | Epic 6 | 6.3 |
| FR30 | Epic 6 | 6.3 |
| FR31 | Epic 6 | 6.3 |
| FR32 | Epic 6 | 6.4 |
| FR33 | Epic 6 | 6.1 |
| FR34 | Epic 7 | 7.2 |
| FR35 | Epic 7 | 7.3 |
| FR36 | Epic 7 | 7.4 |
| FR37 | Epic 7 | 7.4 |
| FR38 | Epic 7 | 7.2 |
| FR39 | Epic 7 | 7.5 |
| FR40 | Epic 7 | 7.5 |
| FR41 | Epic 8 | 8.1 |
| FR42 | Epic 8 | 8.3 |
| FR43 | Epic 8 | 8.2 |
| FR44 | Epic 8 | 8.4 |
| FR45 | Epic 8 | 8.5 |
| FR46 | Epic 8 | 8.6 |
| FR47 | Epic 1 | 1.5 |
| FR48 | Epic 8 | 8.1 |
| FR49 | Epic 8 | 8.1 |
| FR50 | Epic 8 | 8.7 (see AR35) |
| FR51 | Epic 8 | 8.1 |
| FR52 | Epic 8 | 8.1 |

**NFR traceability:** NFR1–NFR4 addressed in Epic 1 (1.5), Epic 6/7 outputs and logging (6.x, 7.x, 8.4); NFR5–NFR8 in Epic 7 and 8.3; NFR9–NFR12 in Epic 6.1 and 8.1; NFR13–NFR15 across Epics 3–5 (testability, `prompts/`, `config/`) and Epic 8 orchestration.

## Epic List

### Epic 1: Trustworthy project baseline

Adi can clone a repo that matches the locked stack, layout, and secret-handling rules so every later epic builds on the same foundation.

**FRs covered:** FR47 (credential contract). **ARs covered:** AR1–AR4, AR32–AR33, AR7 (CI guard placeholder). **NFRs:** NFR2, NFR4 (and NFR1/NFR3 enforced as constraints in acceptance criteria).

### Epic 2: Validated artist catalogs

Adi can point the tool at an input folder and get deterministic validation of structure, required fields, and images before any model spend.

**FRs covered:** FR1–FR6.

### Epic 3: Research-backed positioning

Adi gets a persisted research report with web-grounded positioning, visual language, and explicit fact vs inference separation for downstream agents.

**FRs covered:** FR7–FR12. **ARs covered:** AR5–AR10 (Research slice), AR8, AR11–AR14 (minimal run artifact), AR15 (descriptor model pin).

### Epic 4: Gallery-voice listings

Adi gets structured content (copy + SEO + CTAs) that respects purchase mode and never invents missing product facts.

**FRs covered:** FR13–FR19. **ARs covered:** AR5–AR7, AR9–AR10 (Content slice), AR22–AR24, AR14.

### Epic 5: Quality gate before publish

Adi gets pass / warn / blocked QA with actionable reasons; blocked runs stop before Executor.

**FRs covered:** FR20–FR27. **ARs covered:** AR5–AR7, AR9–AR10 (QA slice), AR15, AR24.

### Epic 6: Local publish pack

Adi gets append-only run directories with Shopify-ready payloads, preview HTML, and Lovable artifacts—including optional render-only refresh.

**FRs covered:** FR28–FR33. **ARs covered:** AR9 (ShopifyPayloadsSchema), AR11–AR14, AR28–AR31.

### Epic 7: Shopify drafts without surprises

Adi can push persisted payloads to draft products with images, collections, metafields, idempotency, and per-product failure tolerance.

**FRs covered:** FR34–FR40. **ARs covered:** AR16–AR21.

### Epic 8: One-command pipeline

Adi can `validate`, `run` the full agent chain, and `push` with progress, summaries, correct exit codes, and persisted stage outputs.

**FRs covered:** FR41–FR46, FR48–FR49, FR51–FR52; FR50 via Story 8.7 once AR35 is decided. **ARs covered:** AR25–AR27, AR34.

---

## Epic 1: Trustworthy project baseline

**Goal:** ESM Commander scaffold, pinned toolchain, repo layout, and early credential validation aligned with architecture—no `dotenv`, no barrels.

### Story 1.1: Commander.js ESM CLI scaffold

As Adi,  
I want an ESM-only Node package with a Commander entry and a no-op `adi_s --help`,  
So that the CLI contract exists before features land.

**Acceptance Criteria:**

**Given** a fresh checkout  
**When** `node --env-file=.env` is documented and `npm run build` / `npm test` succeed  
**Then** `adi_s --help` lists subcommands placeholders (`run`, `validate`, `push`, `render`) per architecture  
**And** `"type": "module"` is set with no CommonJS interop (AR4).

### Story 1.2: Toolchain pins and quality gates

As Adi,  
I want TypeScript 5.7+, ESLint 9 flat config, Prettier, Vitest, and tsup wired,  
So that the codebase stays consistent as agents land.

**Acceptance Criteria:**

**Given** the scaffold from Story 1.1  
**When** CI or local `npm run lint` and `npm test` run  
**Then** they enforce the stack pins from AR2 (document any intentional deviation in README).

### Story 1.3: Repository layout and git hygiene

As Adi,  
I want `src/` packages per architecture plus `prompts/`, `config/`, `inputs/`, `outputs/`, `tests/`, `docs/`,  
So that later epics drop files into the right homes.

**Acceptance Criteria:**

**Given** Story 1.1–1.2 complete  
**When** the tree is inspected  
**Then** folders match AR32 and `.gitignore` excludes `.env`, `inputs/`, and `outputs/` (NFR4).

### Story 1.4: Schema folder guard for nullableOptional

As Adi,  
I want a CI grep (or test) that rejects bare `.optional()` in `src/schemas/`,  
So that AR7 is mechanically enforced.

**Acceptance Criteria:**

**Given** `src/schemas/` exists  
**When** a contributor adds `z.string().optional()` under `src/schemas/`  
**Then** the guard fails with a clear message pointing to `nullableOptional()`.

### Story 1.5: Credential loading contract (no dotenv)

As Adi,  
I want documented `.env` keys and early failure when required secrets are missing,  
So that FR47 and NFR2 are satisfied without the `dotenv` package (AR3).

**Acceptance Criteria:**

**Given** `.env` is incomplete  
**When** any command that needs AI or Shopify keys runs  
**Then** the process exits with code 1 and a message listing missing keys (no secret values printed).

---

## Epic 2: Validated artist catalogs

**Goal:** Parse the structured input directory, extract artist and product metadata, validate, and emit actionable errors—no agent calls.

### Story 2.1: Parse and extract input directory

As Adi,  
I want `adi_s` to read artist metadata and each product folder into typed structures,  
So that FR1–FR3 are satisfied before validation.

**Acceptance Criteria:**

**Given** a valid sample input tree from architecture/PRD  
**When** the parser runs  
**Then** artist name, links, notes, and per-product name, images, and optional fields (price, dimensions, material, purchase mode) populate a validated internal model.

### Story 2.2: Preflight validation rules

As Adi,  
I want required fields and at least one readable image per product enforced,  
So that FR4–FR5 block bad runs before tokens are spent.

**Acceptance Criteria:**

**Given** a product missing a required field or images  
**When** `adi_s validate <input_dir>` runs  
**Then** validation fails with exit code 1 and messages identifying product and field (FR6).

### Story 2.3: Validation-only path and exit codes

As Adi,  
I want `validate` to perform the same checks `run` will use,  
So that FR43 and FR46 (validation branch) behave consistently.

**Acceptance Criteria:**

**Given** Story 2.1–2.2  
**When** `adi_s validate` completes on good input  
**Then** exit code is 0 and no AI clients are invoked.

---

## Epic 3: Research-backed positioning

**Goal:** Research agent via descriptor + `runAgent`, Responses API + web search, Zod boundaries, persisted output with fact/inference separation.

### Story 3.1: Research Zod schemas and fixtures

As Adi,  
I want `ResearchInputSchema` and `ResearchReportSchema` (including `designLanguageImagery`) with `factSources` separation,  
So that AR9–AR10 hold for the research boundary.

**Acceptance Criteria:**

**Given** golden JSON fixtures  
**When** schemas parse them  
**Then** invalid shapes fail and `nullableOptional()` is used per AR7.

### Story 3.2: Generic runAgent + Research descriptor

As Adi,  
I want one generic runner and a research descriptor with `tools: [{ type: 'web_search' }]` and pinned model (AR8, AR15),  
So that AR5–AR6 are satisfied for Research only.

**Acceptance Criteria:**

**Given** a mock OpenAI client in tests  
**When** `runAgent('research', input)` runs  
**Then** `responses.parse` + `zodTextFormat` path is used (no Chat Completions).

### Story 3.3: Research prompt template and behavioral FRs

As Adi,  
I want `prompts/research.md` with `{{var}}` rendering and outputs covering style, positioning, mood, and low-confidence behavior,  
So that FR7–FR11 are reflected in generated copy.

**Acceptance Criteria:**

**Given** rendered prompt with fixture variables  
**When** the agent returns a report  
**Then** confirmed vs inferred sections are populated per FR12 and AR10.

### Story 3.4: Persist research artifact to run directory

As Adi,  
I want research JSON written atomically into the run tree with manifest bookkeeping,  
So that NFR9–NFR10 and AR11–AR14 begin for the pipeline.

**Acceptance Criteria:**

**Given** PersistenceClient exists  
**When** research completes  
**Then** output is on disk before any next stage is invoked and `manifest.json` records the execution.

---

## Epic 4: Gallery-voice listings

**Goal:** Content agent with brand rules and prompts; structured package for QA and Executor.

### Story 4.1: Brand rules loader

As Adi,  
I want `config/brand-rules.yaml` loaded and validated via `loadBrandRules()`,  
So that AR22 and NFR14 hold.

**Acceptance Criteria:**

**Given** invalid YAML or schema mismatch  
**When** the loader runs  
**Then** startup fails with a parseable error referencing the file and field.

### Story 4.2: Content schemas and prompt template

As Adi,  
I want `ContentInputSchema`, `ContentPackageSchema`, and `prompts/content.md`,  
So that AR9 and AR23 are satisfied and BrandRules flow per AR24.

**Acceptance Criteria:**

**Given** research output + brand rules  
**When** content input is built  
**Then** template render throws `PromptRenderError` on missing variables.

### Story 4.3: Content agent integration

As Adi,  
I want the Content agent to produce titles, descriptions, SEO fields, and CTAs per purchase mode without inventing missing facts,  
So that FR13–FR19 are met.

**Acceptance Criteria:**

**Given** products with gaps in dimensions/material  
**When** content is generated  
**Then** copy omits or softens unknowns without fabricated specifics (FR19).

### Story 4.4: Persist content package

As Adi,  
I want the content package written under the run directory with manifest updates,  
So that FR51 continuity holds into QA.

**Acceptance Criteria:**

**Given** Story 3.4 persistence  
**When** content completes  
**Then** the artifact path is recorded and prior stages remain unmodified (NFR12).

---

## Epic 5: Quality gate before publish

**Goal:** QA agent evaluates tone, facts, structure, purchase-mode consistency; orchestrator respects blocked vs warnings.

### Story 5.1: QA schemas and descriptor

As Adi,  
I want `QAInputSchema`, `QAReportSchema`, and a QA descriptor (cheaper model allowed per AR15),  
So that AR5–AR7 and AR9 hold for QA.

**Acceptance Criteria:**

**Given** content + research inputs  
**When** QA input is assembled  
**Then** schema validation passes for golden fixtures.

### Story 5.2: QA evaluations and messaging

As Adi,  
I want evaluations for brand tone, fabricated facts, Shopify field completeness, and purchase-mode/CTA consistency with pass/warn/blocked and reasons,  
So that FR20–FR25 are covered.

**Acceptance Criteria:**

**Given** a fixture with invented biography detail  
**When** QA runs  
**Then** blocked or warning status includes actionable text (FR25).

### Story 5.3: Orchestrator respects QA gate

As Adi,  
I want blocked QA to stop before Executor while warnings flow to summary,  
So that FR26–FR27 are enforced.

**Acceptance Criteria:**

**Given** a blocked QA fixture  
**When** pipeline runs  
**Then** no executor stage runs and exit path aligns with FR46 / AR27 (code 2 for QA blocked when wired in Epic 8).

---

## Epic 6: Local publish pack

**Goal:** Executor builds local Shopify payloads; `render()` produces preview + Lovable bundle; optional `adi_s render`.

### Story 6.1: Run directory lifecycle and manifest

As Adi,  
I want run IDs and append-only semantics per AR12–AR13,  
So that FR33 and NFR12 are satisfied.

**Acceptance Criteria:**

**Given** two consecutive runs  
**When** outputs are compared  
**Then** earlier run directories are untouched and new run gets a unique path.

### Story 6.2: Executor payloads and ShopifyPayloadsSchema

As Adi,  
I want local JSON payloads for draft Shopify structure including metafields and purchase mode,  
So that FR28 and AR9 Executor slice are met (still no network in `run`).

**Acceptance Criteria:**

**Given** QA-pass content  
**When** executor runs  
**Then** payloads validate against `ShopifyPayloadsSchema` and omit any API secrets (NFR3).

### Story 6.3: Render pipeline (preview + Lovable)

As Adi,  
I want `render()` to emit `preview.html`, `lovable_prompt.md`, and reference files per AR28–AR31,  
So that FR29–FR31 hold and imagery failures degrade gracefully (AR31).

**Acceptance Criteria:**

**Given** research `designLanguageImagery`  
**When** render selects references  
**Then** up to three diversified types are preferred and footnotes appear in `lovable_prompt.md`.

### Story 6.4: Standalone `adi_s render`

As Adi,  
I want `adi_s render <run_dir>` to regenerate preview/Lovable outputs into `renders/<render_id>/`,  
So that FR32 is satisfied without re-running agents (AR29).

**Acceptance Criteria:**

**Given** a completed run with optional override inputs  
**When** `adi_s render` runs  
**Then** upstream agent artifacts are not mutated (AR13).

---

## Epic 7: Shopify drafts without surprises

**Goal:** `ShopifyClient` real + in-memory; draft-only pushes; staged uploads; idempotency; push log.

### Story 7.1: ShopifyClient interface and fakes

As Adi,  
I want `ShopifyClient` as the only integration surface with `ShopifyClientImpl` and `InMemoryShopifyClient`,  
So that AR16 and NFR13/NFR8 hold.

**Acceptance Criteria:**

**Given** unit tests  
**When** push logic runs against in-memory client  
**Then** no network is required and failures can be simulated per product.

### Story 7.2: Draft product create with metafields

As Adi,  
I want draft products created with required fields and custom metafields,  
So that FR34 and FR38 hold with AR18 enforced.

**Acceptance Criteria:**

**Given** a valid local payload  
**When** create mutation runs (test or sandbox)  
**Then** `status` remains draft-only constant (AR18).

### Story 7.3: Staged image uploads and ordering

As Adi,  
I want images uploaded in order via staged uploads,  
So that FR35 and AR19 are satisfied.

**Acceptance Criteria:**

**Given** multiple local image files  
**When** push attaches media  
**Then** order matches payload ordering and retries respect NFR5.

### Story 7.4: Collections and purchase mode

As Adi,  
I want artist collection assignment and priced vs contact-for-price representation,  
So that FR36–FR37 are met.

**Acceptance Criteria:**

**Given** mixed purchase modes in one run  
**When** push completes  
**Then** each product reflects the correct mode in Shopify.

### Story 7.5: Idempotency, duplicates, and push log

As Adi,  
I want slug-based lookup, duplicate warnings, persisted payloads, and `push_log.json` per product with continue-on-failure,  
So that FR39–FR40 and AR17, AR20–AR21, NFR5, NFR7 are satisfied.

**Acceptance Criteria:**

**Given** a duplicate slug scenario  
**When** push runs  
**Then** Adi sees a warning and push log records per-product status without aborting the whole batch on one failure (AR21).

---

## Epic 8: One-command pipeline

**Goal:** Wire `run` / `validate` / `push`, sequential agents with persistence, Logger + summary + exit codes.

### Story 8.1: Orchestrated `adi_s run` with stage persistence

As Adi,  
I want Research → Content → QA → Executor in order with each stage persisted before the next external call,  
So that FR48–FR49, FR51–FR52, and NFR6/NFR9 are met.

**Acceptance Criteria:**

**Given** valid input  
**When** `adi_s run` completes  
**Then** purchase mode is consistent end-to-end and intermediate dirs exist after each stage.

### Story 8.2: `validate` command wiring

As Adi,  
I want `adi_s validate` to reuse Epic 2 validators with zero agent calls,  
So that FR43 is satisfied.

**Acceptance Criteria:**

**Given** invalid image folder  
**When** `adi_s validate` runs  
**Then** process exits 1 before any OpenAI client initialization.

### Story 8.3: `adi_s push` command

As Adi,  
I want push to read persisted payloads, call ShopifyClient, and surface batch results,  
So that FR42, FR40, NFR7 are met.

**Acceptance Criteria:**

**Given** a run directory with payloads  
**When** `adi_s push` runs  
**Then** push log and exit code 3 on hard failure paths per AR27.

### Story 8.4: Logger to stdout and run_log with redaction

As Adi,  
I want dual logging with secret redaction from env values ≥8 chars,  
So that FR44, AR25–AR26, and NFR1 are met.

**Acceptance Criteria:**

**Given** secrets present in env  
**When** logs emit user-facing lines  
**Then** secret substrings never appear in stdout or `run_log.md`.

### Story 8.5: Final review summary

As Adi,  
I want `renderFinalSummary()`-style stdout summary with paths and QA status,  
So that FR45 and AR34 are met (format per architecture Step 7).

**Acceptance Criteria:**

**Given** a completed or blocked run  
**When** the CLI finishes  
**Then** summary includes pass/warn/blocked, key paths, and warnings do not block exit when not blocked.

### Story 8.6: Exit code mapping

As Adi,  
I want `mapErrorToExitCode` centralized per AR27 covering validation, QA blocked, and push failures,  
So that FR46 is complete.

**Acceptance Criteria:**

**Given** controlled failures for validation, QA blocked, and push  
**When** CLI exits  
**Then** codes are 1, 2, and 3 respectively; success is 0.

### Story 8.7: Operator retry for failed steps (AR35 decision)

As Adi,  
I want either documented whole-run retry **or** `adi_s run --resume-from <step>` after you choose MS1b vs now,  
So that FR50 is satisfied without guessing product intent.

**Acceptance Criteria:**

**Given** Adi’s recorded decision on AR35 (defer vs implement flag)  
**When** this story is implemented  
**Then** README and CLI behavior match that decision and QA-blocked reruns do not corrupt prior artifacts.

---

## Workflow validation (Step 4)

- **FR coverage:** FR1–FR52 each appear in the map above. **NFRs:** Traced in epic notes and stories (security, reliability, integrity, maintainability).
- **Starter / foundation:** Epic 1 Story 1.1 satisfies AR1 “initialization first.”
- **Story sizing:** Each story targets one dev-agent context; forward dependencies only within prior stories in the same epic.
- **AR35:** Isolated in Story 8.7 pending your call on `--resume-from` vs defer to MS1b.

**Next BMad moves:** Run **`bmad-sprint-planning`** to generate `_bmad-output/implementation-artifacts/sprint-status.yaml`, then **`bmad-create-story`** for the first backlog story.

---

## Epic 9: Enhance existing Shopify listings ✅ DONE

**Goal:** Improve listings already in Shopify preview-first; backup original to `adi_s.original_body`.

| Story | Title | Status |
|-------|-------|--------|
| 9.1 | Admin read/update client | done |
| 9.2 | Enhance pipeline | done |
| 9.3 | `adi_s enhance` command (preview/`--apply`, `--input-dir`) | done |
| 9.4 | Enhance tests + live validation | done |

---

## Epic 10: Functional headless site — IN PROGRESS

**Goal:** Static site reads live Shopify via Storefront API; deployed on **Cloudflare Pages**.

> **Amended 2026-06-14:** Story 10.3 hosting changed from Hostinger FTP → Cloudflare Pages. See `sprint-change-proposal-2026-06-14-cloudflare-hosting.md` and `docs/platform-architecture.md`.

| Story | Title | Owner | Acceptance |
|-------|-------|-------|------------|
| 10.1 | Storefront metafields + read model spec | dev | PUBLIC_READ metafields; docs delivered | **done** |
| 10.2 | Site Storefront wiring (Git / Cursor) | operator | Site fetches artist collection products; series tabs | **done** (Itzik template) |
| 10.3 | **Cloudflare Pages** deploy + SPA routing | operator | `main` → guzmmelier.com; `staging` → staging.guzmmelier.com; deep links; amber banner | **done** |
| 10.4 | Go-live verification | operator | ≥22 published products visible; inquire CTA; checkout test | ready |
| 10.5 | **Multi-artist site UI** | dev | `getArtists()` drives index; `ArtistDetail` reads Shopify metafields for any handle | ready |
| 10.6 | Pilot second artist | operator + dev | adi_s run/push + publish; 10.5 on staging; merge after review | backlog |

**Reference:** `docs/cloudflare-migration.md`, `docs/staging-site.md`, `sprint-session-2026-06-14-staging-complete.md`

---

## Epic 11: Reconcile manual uploads — BACKLOG

**Goal:** Replace one-off reconcile script with `adi_s reconcile --input-dir <artist> [--apply]`.

### Story 11.1: Delete duplicate empty collections

As Adi, I want reconcile to remove known duplicate empty collection handles safely, so store hygiene is repeatable.

### Story 11.2: Normalize vendor, metafields, tags, collections

As Adi, I want manually uploaded products set to Guzmmelier vendor with `adi_s.*` metafields and artist collection assignment.

### Story 11.3: Series heuristics and overrides

As Adi, I want products auto-assigned to series collections (neo-pop, line-art, popi) with optional `--series-map` override.

### Story 11.4: Chain to enhance

As Adi, I want reconcile to optionally run enhance after normalization.

### Story 11.5: Reconcile tests

As Adi, I want unit tests covering normalize logic with InMemoryShopifyClient.

---

## Epic 12: Operator toolkit — IN PROGRESS

### Story 12.1: `adi_s doctor` — **DONE**

As Adi, I want one command reporting env, Shopify connectivity, publish/draft counts, and last run age.

### Story 12.2: Decision inbox

As Adi, I want QA blocks and push failures written to `outputs/_inbox/decisions.md` for review.

### Story 12.3: Inventory in doctor

As Adi, I want doctor to summarize products per collection without a separate script.

---

## Epic 13: Autonomy phase 1 (MS2) — BACKLOG

### Story 13.1: Watch inputs folder

As Adi, I want notification when a new artist folder appears under `inputs/`.

### Story 13.2: Scheduled enhance preview

As Adi, I want documented schedule (Task Scheduler) for enhance preview without auto-apply.

### Story 13.3: Interrupt-only-when rules

As Adi, I want user-guide rules defining when the system asks vs runs silently.

---

## Epic 14: Publication and handle contract — BACKLOG

### Story 14.1: Sync Shopify handle from slug

As Adi, I want push/update to set `product.handle` from `adi_s.product_slug` for registry alignment.

### Story 14.2: Optional `adi_s publish`

As Adi, I want `adi_s publish --collection <handle>` to publish products to Online Store after explicit confirmation.

### Story 14.3: Certificate registry handle doc

As Adi, I want documentation that Lovable `/admin/artworks` handles must match Shopify product handles.

---

## Correct Course note (2026-06-11)

Sprint Change Proposal approved: `_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-11.md`
