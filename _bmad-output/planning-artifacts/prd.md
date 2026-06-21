---
stepsCompleted: ['step-01-init', 'step-02-discovery', 'step-02b-vision', 'step-02c-executive-summary', 'step-03-success', 'step-04-journeys', 'step-05-domain', 'step-06-innovation', 'step-07-project-type', 'step-08-scoping', 'step-09-functional', 'step-10-nonfunctional', 'step-11-polish']
releaseMode: phased
inputDocuments: ['product-brief-adi_s.md']
workflowType: 'prd'
documentCounts:
  briefs: 1
  research: 0
  projectDocs: 0
  projectContext: 0
classification:
  projectType: cli_tool
  domain: general
  complexity: low
  projectContext: greenfield
milestones:
  MS1: "DONE — validate → run → push → enhance; headless metafield contract; artist catalog in Shopify"
  MS1b: "Live public site — Storefront-wired static site deployed; published products visible (Epic 10)"
  MS2-phase-1: "Operator autonomy — doctor, inbox, folder watch, scheduled enhance preview (Epic 13)"
  MS2-phase-2: "Proactive research and optimization suggestions (deferred)"
---

> **Amendment — June 2026:** Lovable workflow removed from adi_s and site runtime. Base React site was Lovable scaffold → Git export (cost + control). See `docs/platform-architecture.md`.

# Product Requirements Document - adi_s

**Author:** Adi
**Date:** 2026-05-05

## Executive Summary

adi_s is a CLI-driven workflow automation system that onboards artists to The Guzmmelier — a premium digital art gallery and e-commerce brand — by orchestrating specialized AI agents from minimal input to operationally complete output. The founder provides an artist name, social links, and product images in a structured input directory. The system researches, writes, quality-checks, structures, and executes: creating fully-formed Shopify draft products via API (titles, descriptions, images, pricing, tags, metafields, collection assignment, and purchase mode — all matching the artist's brand direction) alongside a visual page preview. A fifth capability, **`adi_s enhance`**, improves existing Shopify listings preview-first with original backup.

The public site uses a **headless Shopify read model**: a static site (built in Lovable, exported to Git, hosted on Hostinger) reads live product and collection data via the Storefront API. Lovable is for **initial site build and export**, not per-artist page generation. Store reconciliation for manually uploaded products is supported via operator tooling (Epic 11).

The target user is the sole founder-operator who currently bottlenecks gallery growth by manually performing every step between "new artist" and "live on site." adi_s shifts the operating model from doing to approving.

### What Makes This Special

AI content tools solve the blank-page problem but leave the operational middle untouched — the checking, structuring, formatting, system integration, and quality enforcement that turns generated text into a live product. adi_s closes that gap by treating execution as the product, not content. The workflow ends at real system state: Shopify draft products exist with correct structure, metadata, images, pricing, and collection placement — not a document telling you what to go create manually.

Quality enforcement is a feature, not friction. A dedicated QA agent gates every output against brand standards, factual accuracy, and structural completeness — the system rejects its own work before the founder ever sees it. Early rejection rates prove the gate works; over time, rejections become training signals that improve the upstream agents.

The core insight: "useful is not enough — operationally complete is the bar."

## Project Classification

| Dimension | Value |
|-----------|-------|
| Project Type | CLI tool — workflow orchestration with API integrations (Shopify, AI models) |
| Domain | General (creative e-commerce — no regulatory compliance requirements) |
| Complexity | Low (single user, no multi-tenancy; complexity lives in AI orchestration design) |
| Project Context | Greenfield |
| MS1 | Human-initiated onboarding: CLI → 4 agents → Shopify drafts (fully structured) + preview + Lovable prompt |
| MS2 | Autonomous optimization: SEO monitoring, content freshness, cross-artist intelligence |

## Success Criteria

### User Success

The system "gets it" when a Shopify draft looks like it was prepared by someone who understands the brand: premium non-generic title, strong product description, correct artist/vendor, correct product type, relevant tags, correct purchase mode, organized images, and all important metafields filled. It should not feel like raw AI text pasted into Shopify.

**Approval threshold:** The founder may adjust a few words or correct a small detail, but should not need to rewrite the artist story, rebuild product listings, or rethink the page direction. Core structure, tone, story, descriptions, and Shopify fields arrive correct.

**Failure handling:** When the system cannot proceed (e.g., sparse online presence for an artist), it halts, reports what it couldn't resolve, and waits for the founder to provide additional resources or guidance. It does not guess or proceed with insufficient data.

### Business Success

| Metric | Target | Timeframe |
|--------|--------|-----------|
| Manual effort reduction | 60–70% less time per artist vs. current process | POC (3 months) |
| Content approval rate | Founder approves without substantive rewrites in 3/5 test runs | POC |
| Repeatability | Second artist onboarded without rebuilding the workflow | POC |
| Operational model shift | Founder operates as approver, not assembler | Post-POC validation |

### Technical Success

| Requirement | Criteria |
|-------------|----------|
| Execution model | Long-running CLI — kick off and come back to review |
| Shopify output | Draft products with all required fields: title, description, vendor, type, tags, images, price/contact mode, metafields, collection assignment |
| Website output | Visual preview + Lovable-ready prompt reflecting artist-specific direction |
| Error behavior | Halt-and-report on insufficient data; never proceed silently with bad input |
| QA gate | Blocks output that fails brand tone, factual accuracy, or structural completeness checks |

### Measurable Outcomes

- 1 artist + 3–5 products go from input directory to reviewable Shopify drafts + page preview in a single CLI run
- Product descriptions are non-generic and brand-aligned (human-judged)
- All Shopify metafields populated correctly without manual fixup
- Purchase mode (price vs. contact-for-price) assigned correctly per product
- Artist collection assignment is correct without intervention

## User Journeys

### Journey 1: Happy Path — Full Onboarding

Adi drops a new artist folder into the input directory: artist name, Instagram and website links, three product names each with their images, and basic notes (prices, medium, dimensions for two of them). He runs `adi_s run ./artists/elena-voss/` and walks away.

The Research Agent finds the artist's background, identifies their visual style and collector appeal, and recommends a page mood. The Content Agent generates the artist story, bio, all product descriptions, SEO titles, tags, and CTA copy — all structured and mapped to their placements. The QA Agent checks everything: no fabricated facts, premium tone, no generic language, correct Shopify field structure, purchase mode matches what Adi provided. Everything passes.

The Executor generates Shopify product payloads (saved locally), a visual preview, and a Lovable-ready prompt reflecting the Research Agent's mood direction.

Adi returns, runs `adi_s push ./outputs/elena-voss/run_20260505/`, reviews the drafts in Shopify, scans the preview. Tweaks one product description sentence. Pastes the Lovable prompt. Publishes. Total manual effort: 15 minutes.

**Capabilities revealed:** End-to-end pipeline orchestration, structured input parsing, Shopify API integration, visual preview generation, Lovable prompt generation.

### Journey 2: Sparse Artist Data

Adi adds a new artist — an emerging creator with only a minimal Instagram presence and no personal website. He provides the artist name, an Instagram link, three product names with images, and a note: "emerging artist, no press coverage."

The Research Agent searches but finds limited background — no interviews, no exhibitions list, no press. It has the Instagram feed and Adi's notes. Rather than inventing a backstory, it flags: "Limited artist data available. Proceeding with provided context only. Story will be based on visual style analysis from Instagram and your product notes. Recommend providing additional artist notes if you want a richer story."

Adi decides the Instagram analysis is enough for now. The workflow continues — the Content Agent writes a shorter, honest story focused on visual style and the work itself, avoiding fabricated biography. QA passes it because nothing is invented. Outputs are generated normally.

**Capabilities revealed:** Graceful degradation with insufficient data, low-confidence warning + user decision point, honest content generation (never fabricates), option to provide more context vs. proceed with available data.

### Journey 3: QA Rejection

Adi runs the workflow for a new artist. The Research Agent completes successfully, the Content Agent generates all copy. But the QA Agent blocks: "Product descriptions for items 2 and 3 are generic — they could describe any abstract painting. Story uses the phrase 'explores the boundaries of...' which is flagged as non-premium cliché. Blocking execution."

Adi sees the rejection reason in the CLI output. He has two options: provide additional guidance ("these pieces are about urban decay, emphasize the texture and materiality") or simply retry and let the Content Agent regenerate with the QA feedback as context.

He adds a note and retries. The Content Agent produces more specific descriptions. QA passes. Execution proceeds.

**Capabilities revealed:** QA gate with actionable rejection reasons, retry mechanism with user-provided guidance, feedback loop between QA and Content agents.

### Journey 4: Review & Refinement

The workflow completes successfully. Adi pushes to Shopify and reviews the three draft products. Titles are strong, descriptions are brand-aligned, tags are relevant, images are correctly assigned, pricing is set correctly on two products and "contact for price" on the third (as he specified).

He changes one word in a product title — personal preference, not an error. He adjusts the order of images on one product. He reads the Lovable prompt and the visual preview — the page direction feels right.

He pastes the prompt into Lovable, reviews the generated page, and publishes both the Shopify products and the Lovable page. Done.

**Capabilities revealed:** Output quality sufficient for minimal manual intervention, correct purchase mode assignment per product, image organization per product.

### Journey 5: Mixed Purchase Mode

Adi adds an artist with five products: three limited edition prints at fixed prices, one original painting at "contact for price," and one commissioned piece also at "contact for price." He specifies the purchase mode in his product notes alongside each product.

The system correctly assigns pricing to the three prints (with the exact amounts Adi provided) and sets the "contact for price" mode on the painting and commission — including the correct CTA copy for each mode ("Add to Cart" vs. "Inquire About This Piece").

The Content Agent writes descriptions appropriate to each mode: the priced items emphasize accessibility and edition details; the contact items emphasize exclusivity and the collector experience. QA validates that purchase mode and CTA copy match for every product.

**Capabilities revealed:** Per-product purchase mode handling, mode-aware content generation, QA validation of mode/CTA consistency.

### Journey 6: Visual Direction Override

The workflow runs. The Research Agent analyzes the artist's Instagram and suggests a dark, moody page direction with deep purples and minimal whitespace — based on the artist's portfolio aesthetic.

Adi reviews the preview and disagrees. The artist's work is dark, but Adi wants the page to contrast it — clean white background, letting the artwork speak against a gallery-like neutral space. He overrides: "Change direction to clean white gallery aesthetic, minimal, let the artwork be the color."

The Executor regenerates **only** the visual preview and Lovable prompt with Adi's direction. The artist story, product descriptions, and Shopify payloads are not re-run — they are content-complete and unaffected by page visual direction. Adi approves the new version.

**Capabilities revealed:** Visual direction presented for approval before finalization, override mechanism that regenerates only preview + Lovable prompt (not upstream content or Shopify payloads), no wasted computation.

### Journey 7: Shopify Push Failure

The full pipeline completes — Research, Content, QA all pass. The Executor generates the visual preview, Lovable prompt, and Shopify payloads locally. Adi runs `adi_s push` but the Shopify API returns an error: rate limit hit, or authentication token expired, or a field validation failure.

The system reports: "Shopify push failed for 2/3 products. Reason: API rate limit. Payloads preserved at [local path]. Re-run `adi_s push` to retry."

Adi waits a minute and re-runs `adi_s push`. The products are created successfully. No content regeneration needed.

**Capabilities revealed:** Resilient execution with local payload persistence, isolated retry for the push step only, no wasted computation on upstream agents.

### Journey 8: Missing Required Product Input

Adi adds an artist folder with three products, but one product folder is missing images and another has no purchase mode specified. He runs `adi_s run`.

Before any AI agents execute, the system performs preflight validation on the input directory structure. It blocks immediately: "Validation failed — Product 2: missing required images. Product 3: missing purchase mode (priced or contact_for_price). Fix input and rerun."

No AI tokens are spent. No research is started. Adi fixes the input directory and reruns. Validation passes, pipeline proceeds.

**Capabilities revealed:** Preflight input validation before AI execution, clear required-field error reporting, no wasted AI computation on invalid input.

### Journey 9: Safe Testing Without Shopify

Adi is testing a new artist workflow during development, or wants to preview output before committing to Shopify. He runs `adi_s run` — which by design never touches external systems.

The system performs the full pipeline: Research, Content, QA, visual preview, Lovable prompt, and Shopify payload generation. All outputs are saved locally. Adi inspects the output directory, confirms quality, and only when satisfied runs `adi_s push` to create Shopify drafts.

The `run`/`push` separation means every run is inherently safe — no external state changes until explicitly requested.

**Capabilities revealed:** Safe testing without external system changes, full pipeline validation without side effects, local output inspection before committing.

### Input Structure Note

For MS1, product identity and product-image mapping are provided by Adi through the input directory structure. Each product's name, images, and optional metadata are co-located in the input. The system validates the mapping but does not attempt to guess which images belong to which product. No image classification logic is needed for MS1.

### Journey Requirements Summary

| Capability | Revealed By |
|------------|-------------|
| End-to-end pipeline orchestration | Journey 1 |
| Structured input directory parsing + validation | Journey 1, 8 |
| Preflight validation before AI execution | Journey 8 |
| Shopify API integration (full metadata) | Journey 1, 4, 7 |
| Visual preview + Lovable prompt generation | Journey 1, 6 |
| Low-confidence warning + user decision point | Journey 2 |
| Never fabricate hard facts | Journey 2, all |
| QA gate with actionable rejection reasons | Journey 3 |
| Retry with user guidance | Journey 3 |
| Per-product purchase mode handling | Journey 5 |
| Visual direction override (preview + prompt only) | Journey 6 |
| Local payload persistence on push failure | Journey 7 |
| Isolated step retry (push only) | Journey 7 |
| Safe execution by default (run/push separation) | Journey 9 |
| Image validation (warn if missing/unreadable) | Journey 8, all |
| Unknown facts left blank or written around | Journey 2, all |

**Hard constraints (all journeys):**
- The system never invents hard product facts (dimensions, material, edition count, price). If not provided, these are left blank, marked unknown, or written around without false claims.
- Product-image mapping is provided by directory structure, not inferred by the system.

## Project Scoping & Phased Development

### MVP Strategy & Philosophy

**MVP Approach:** Problem-solving MVP — prove that one artist can flow from input directory to correct Shopify payloads + visual preview without manual assembly. The minimum bar is "this actually works end-to-end for the happy path."

**Development Method:** Fully AI-assisted development using BMAD method. No human developer. Architecture must be modular, well-documented, and buildable through structured story-based implementation.

### MS1a — Core Proof of Concept

**Goal:** One artist flows through the full pipeline and produces correct output.

**Journeys Supported:**
- Journey 1: Happy Path — full onboarding
- Journey 4: Review & Refinement — output is usable with minor edits

**Must-Have Capabilities:**
- Input directory parsing (artist name, links, product names, images, notes)
- Research Agent: artist background, style, positioning, page mood
- Content Agent: artist story, product descriptions, SEO fields, all structured content
- QA Agent: pass/warning/blocked gate (basic — brand tone, no fabrication, completeness)
- Executor: generate Shopify payloads (saved locally), visual preview, Lovable-ready prompt
- `adi_s run <input_dir>` command with progress output
- `adi_s push <output_dir>` command for Shopify draft creation
- Local output structure (structured run directory)
- Configuration via `.env` (credentials) + config file (settings)
- Fact vs. inference separation in the content pipeline

**Not in MS1a:**
- Mixed purchase mode handling (all products can be same mode for POC)
- Visual direction override
- Retry on push failure (just re-run push manually)
- Preflight validation (manual input correctness for POC)
- Idempotency / duplicate detection

### MS1b — MS1 Complete (Hardening & Edge Cases)

**Goal:** All MS1 journeys work reliably. System handles real-world variation.

**Journeys Added:**
- Journey 2: Sparse artist data (low-confidence warning + proceed/pause)
- Journey 3: QA rejection (retry with guidance)
- Journey 5: Mixed purchase mode (per-product price vs. contact-for-price)
- Journey 6: Visual direction override (regenerate preview/prompt only)
- Journey 7: Shopify push failure (local persistence + isolated retry)
- Journey 8: Missing required input (preflight validation)

**Capabilities Added:**
- `adi_s validate <input_dir>` command
- Per-product purchase mode handling
- Visual direction override without re-running upstream agents
- Graceful Shopify push failure + retry
- Preflight input validation
- Idempotency / duplicate prevention warnings
- QA retry with user-provided guidance

**Note:** Journey 9 (safe testing) is inherently satisfied by the `run`/`push` separation — `run` never touches Shopify by default.

### MS2 — Autonomous Optimization

**Goal:** System gets smarter over time without manual triggers.

- SEO performance monitoring → tag/title refinement suggestions
- Content freshness detection (social media updates → flagged refresh)
- Cross-artist intelligence (collection opportunities, style overlaps)
- Quality drift detection across live content
- QA rejection data as training signal for upstream agents

### Vision (Future)

- Every new artist onboarded through the system as standard procedure
- Proprietary knowledge base from 20+ artists
- Pattern applicable to other creative commerce brands

### Risk Mitigation Strategy

**Technical Risks:**
| Risk | Mitigation |
|------|-----------|
| AI output quality inconsistency | QA gate enforces minimum bar; iterative prompt refinement across runs |
| Shopify API integration complexity | Isolated push step — test against Shopify dev store before production |
| Content pipeline architecture | Modular agent design — each agent has defined input/output contracts |
| Fact fabrication by AI | Hard separation rule (confirmed vs. inferred) + QA validation layer |

**Resource Risks:**
| Risk | Mitigation |
|------|-----------|
| Entirely AI-developed (no human coder) | BMAD method provides structured story-based development; clean architecture enables incremental building |
| Scope too large for AI-only development | MS1a/MS1b split — prove core works before adding edge cases |
| Debugging complex agent interactions | Local output persistence at every stage; each agent's output is inspectable |

**Adiet Risks:** Not applicable — single-user internal tool. Success is measured by personal time savings, not adoption.

## Functional Requirements

### Input Management

- FR1: The system can parse a structured input directory containing artist metadata, product folders, and product notes
- FR2: The system can extract artist name, social/website links, and optional artist notes from the input directory
- FR3: The system can extract product name, images, and optional metadata (price, dimensions, material, purchase mode) per product from the input structure
- FR4: The system can validate that all required input fields are present before executing AI agents
- FR5: The system can validate that each product has at least one readable image in a supported format
- FR6: The system can report specific validation errors with actionable messages identifying which product and which field is missing

### Research & Positioning

- FR7: The Research Agent can gather artist background information from provided social media links and web presence
- FR8: The Research Agent can identify the artist's visual style, techniques, and aesthetic language
- FR9: The Research Agent can define collector appeal angle and market positioning for the artist
- FR10: The Research Agent can recommend page mood, visual direction, and palette suggestions for the artist section
- FR11: The Research Agent can flag low-confidence findings when insufficient data is available, rather than fabricating information
- FR12: The Research Agent can distinguish between confirmed facts and inferred positioning in its output

### Content Generation

- FR13: The Content Agent can generate an artist story and short biography in the gallery's premium voice
- FR14: The Content Agent can generate product titles that are premium, non-generic, and SEO-aware
- FR15: The Content Agent can generate product descriptions appropriate to purchase mode (accessibility/edition language for priced; exclusivity/collector language for contact-for-price)
- FR16: The Content Agent can generate SEO fields (meta titles, meta descriptions, tags) per product
- FR17: The Content Agent can generate CTA copy appropriate to purchase mode per product
- FR18: The Content Agent can output all content in a structured format with fields mapped to specific placement targets (Shopify fields, website sections)
- FR19: The Content Agent can write around missing product facts (dimensions, material, edition count) without fabricating them

### Quality Assurance

- FR20: The QA Agent can evaluate content against brand tone standards (premium, non-generic)
- FR21: The QA Agent can detect fabricated facts (biography details, exhibitions, press coverage not supported by research)
- FR22: The QA Agent can verify structural completeness of Shopify field requirements
- FR23: The QA Agent can verify purchase mode and CTA consistency per product
- FR24: The QA Agent can return pass, warning, or blocked status per evaluation
- FR25: The QA Agent can provide actionable rejection reasons explaining each issue found
- FR26: The QA Agent can block downstream execution when status is blocked
- FR27: The QA Agent can surface warnings in the final review summary without blocking execution

### Execution & Output

- FR28: The Executor can generate complete Shopify product payloads (title, description, vendor, type, tags, images, price/contact mode, metafields, collection assignment) and save them locally
- FR29: The Executor can generate a visual preview of the artist page section
- FR30: The Executor can generate a self-contained Lovable-ready AI prompt that produces the artist page when pasted into Lovable's chat
- FR31: The Executor can incorporate the Research Agent's visual direction into the preview and Lovable prompt
- FR32: Adi can override the visual direction and the Executor can regenerate only the preview and Lovable prompt without re-running upstream agents
- FR33: The Executor can save all outputs under a structured run directory with a unique run ID

### Shopify Integration

- FR34: The system can create Shopify draft products via API with all required metadata
- FR35: The system can upload product images to Shopify in the correct order
- FR36: The system can assign products to an artist-specific collection
- FR37: The system can set correct purchase mode representation per product (priced vs. contact-for-price)
- FR38: The system can populate custom metafields (artist name, medium, dimensions, collector angle, edition info)
- FR39: The system can detect potential duplicate products (same artist/product slug) and warn before creating new drafts
- FR40: The system can persist Shopify payloads locally so that push can be retried without re-running the AI pipeline

### CLI Interface

- FR41: Adi can run `adi_s run <input_dir>` to execute the full AI pipeline with all outputs saved locally and no external system changes
- FR42: Adi can run `adi_s push <output_dir>` to explicitly push persisted payloads to Shopify
- FR43: Adi can run `adi_s validate <input_dir>` to perform preflight checks without spending AI tokens
- FR44: The CLI can display human-readable progress lines showing agent status during execution
- FR45: The CLI can produce a final review summary showing pass/warning/blocked status, output paths, and issues
- FR46: The CLI can return meaningful exit codes (0 success, 1 validation failure, 2 QA blocked, 3 push failure)
- FR47: The CLI can load credentials from a `.env` file and fail early with a clear error if required credentials are missing

### Workflow Orchestration

- FR48: The system can execute agents in sequence (Research → Content → QA → Executor) with each agent's output serving as the next agent's input
- FR49: The system can halt the pipeline and report to Adi when an agent cannot proceed (insufficient data, QA blocked)
- FR50: Adi can provide additional guidance or context and retry a failed agent step
- FR51: The system can persist intermediate outputs at each agent stage so any stage's work is inspectable
- FR52: The system can handle per-product purchase mode throughout the entire pipeline (input → content → QA → Shopify payload)

## Non-Functional Requirements

### Security

- API credentials (Shopify, AI APIs) must never appear in generated output files, logs, or committed code
- Credentials are loaded exclusively from `.env` or environment variables
- Generated Shopify payloads stored locally must not contain API keys or tokens
- The `.env` file must be in `.gitignore` by default

### Integration Reliability

- Shopify API calls must handle rate limiting gracefully (backoff and retry, not crash)
- AI API failures (timeout, rate limit, model unavailability) must not lose previously generated work — intermediate outputs are persisted before each external call
- Network failures during Shopify push must result in clear error state with retryable payloads preserved
- External API dependencies must be isolated so that one integration's failure does not corrupt another's output

### Data Integrity

- Once an agent completes its work, that output is persisted to disk before the next agent begins — no in-memory-only pipeline state
- A crashed or interrupted run can be inspected: whatever completed is on disk in the run directory
- Generated content must be deterministically reproducible from the same input + same AI model (within model variance) — no hidden state between runs
- Run directories are append-only: the system never modifies or deletes a previous run's outputs

### Maintainability

- Each agent (Research, Content, QA, Executor) must be independently testable with mock inputs and verifiable outputs
- Agent prompts and brand rules must be configurable without code changes (stored as files/templates, not hardcoded)
- Adding a new Shopify metafield or adjusting brand tone rules should not require modifying agent orchestration logic

## Technical Constraints

*Note: Business domain complexity is low (no regulatory/compliance concerns). These constraints capture platform and implementation decisions that shape architecture.*

### Command Structure

| Command | Purpose | External Side Effects |
|---------|---------|---------------------|
| `adi_s run <input_dir>` | Full AI pipeline: Research → Content → QA → preview + Lovable prompt. All outputs saved locally. | None — no Shopify push |
| `adi_s push <output_dir>` | Push persisted Shopify payloads to Shopify API. Also serves as retry if previous push failed. | Creates Shopify draft products |
| `adi_s validate <input_dir>` | Preflight checks only: input structure, required fields, image validation. No AI tokens spent. | None |

Design principle: **`run` never touches external systems.** The Shopify push is always an explicit, separate action after local review.

### CLI Output Behavior

- Human-readable progress lines during execution:
  ```
  [adi_s] Validating input... ✓
  [adi_s] Research Agent: running...
  [adi_s] Research Agent: complete ✓
  [adi_s] Content Agent: running...
  [adi_s] Content Agent: complete ✓
  [adi_s] QA Agent: checking...
  [adi_s] QA Agent: pass ✓ (1 warning)
  [adi_s] Generating preview... ✓
  [adi_s] Generating Lovable prompt... ✓
  [adi_s] Run complete. Outputs saved to ./outputs/elena-voss/run_20260505_1430/
  ```
- Final summary shows: pass/warning/blocked status, output paths, and any issues requiring attention
- Errors and warnings are actionable (not stack traces — human-readable messages with next steps)
- All commands return meaningful exit codes (0 = success, 1 = validation failure, 2 = QA blocked, 3 = push failure)
- Output paths are printed to stdout for piping

### Shopify API Constraints

- Draft product creation must support: title, description (HTML), vendor, product type, tags, images/media, variants, metafields, collection assignment, and purchase mode
- Image upload via API: understand size limits, accepted formats, and ordering behavior
- Metafield creation: namespace/key structure for custom gallery data (artist name, medium, dimensions, edition info, collector angle)
- Collection assignment: products must be assigned to artist-specific collections at creation time
- Rate limiting awareness: respect Shopify API call limits, implement backoff if needed

### Contact-for-Price Behavior

Shopify does not natively support a "gallery inquiry" purchase mode. Implementation must define:
- How contact-for-price products are represented in Shopify (price hidden or set to 0, draft metadata flags, variant configuration)
- CTA behavior per mode: "Add to Cart" for priced items vs. "Inquire About This Piece" (or equivalent) for contact items
- Metafield or tag-based signaling so the Lovable website knows how to render each product's purchase experience
- Content Agent must generate mode-appropriate descriptions (accessibility/edition language for priced; exclusivity/collector language for contact)

### Lovable Integration Constraints

- MS1 scope: the system generates a visual preview and a Lovable-ready AI prompt — it does not directly modify the Lovable site or push to GitHub
- The Lovable prompt must be self-contained: paste into Lovable's AI chat → page section is created without additional context
- Visual preview serves as the approval artifact — Adi reviews it before pasting the prompt
- Direct Lovable/GitHub integration is a future consideration unless implementation proves trivially simple

### AI Reliability Constraints

The system must maintain a hard boundary between confirmed facts and inferred positioning:
- **Never invent:** price, material, dimensions, edition count, biography details, exhibitions, press coverage, awards, or gallery history
- **May infer:** visual style keywords, mood, collector appeal angle, market positioning, page direction — clearly derived from provided images and social media analysis
- **Separation rule:** confirmed facts (from Adi's input) and inferred positioning (from Research Agent analysis) must be distinguishable in the content pipeline so QA can validate each appropriately
- If a fact is not provided and cannot be confirmed, it is left blank, marked unknown, or written around without false claims

### Image Handling Constraints

- Product-image mapping is provided by Adi through input directory structure (co-located per product)
- The system validates that each product has at least one image and that images are readable/valid format
- The system does not attempt to classify, identify, or infer which images belong to which product
- Image order within a product folder determines display order (or is explicitly specified in metadata)
- Warn on: missing images, unreadable files, unsupported formats

### Configuration and Secrets

- Shopify and AI API credentials must be loaded from environment variables or a local `.env` file
- Secrets must never be committed to the repository or written into generated output artifacts
- Store/domain, API version, default collection behavior, and output paths should be configurable via config file or CLI flags
- The CLI should fail early with a clear error if required credentials are missing

### Publishing Safety

- adi_s does not auto-publish by default
- Shopify products are created as drafts only (push)
- **`adi_s publish`** (optional, Epic 14) may publish operator-selected collections after an explicit flag
- **`adi_s enhance --apply`** updates listing copy but does not change product publication status
- Lovable output includes a visual preview; the live site reads Shopify via Storefront API after deploy
- Adi remains the final approval and publishing step until optional publish automation is enabled

### Idempotency and Duplicate Prevention

- Each workflow run should generate a unique run ID and persist outputs locally
- Shopify payloads should include a stable local product identifier (artist slug + product slug)
- Before creating Shopify drafts, the system should check whether products from the same run or same artist/product slug already exist
- If potential duplicates are found, the CLI should warn Adi before creating new drafts
- MS1 defaults to safe behavior: create new drafts only after confirmation if duplicates are detected

### Local Output Structure

Each run saves outputs under a structured run directory:

```
/outputs/{artist_slug}/{run_id}/
  research_report.json
  content_package.json
  qa_report.json
  shopify_payloads.json
  lovable_prompt.md
  preview.html
  run_log.md
```

These outputs support review, debugging, retry, and future learning. They serve as the contract between `run` and `push` — the push command reads from them, not from memory.

### QA Gate Behavior

QA must return one of three statuses:
- **Pass:** execution may proceed normally
- **Warning:** execution may proceed, but issues are surfaced in the final review summary for Adi to evaluate
- **Blocked:** execution must not proceed; Adi sees actionable rejection reasons and can provide guidance or retry

QA report must explain each issue in actionable language. Blocked issues prevent Shopify execution. Warnings appear in the final review summary.

### Execution Model

Long-running CLI execution is acceptable. The workflow does not need to return in seconds. It should show progress, write logs continuously, persist outputs as they are generated, and produce a final review summary when complete. MS1 does not require shell completion or interactive prompts.
