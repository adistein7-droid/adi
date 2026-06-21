---
stepsCompleted: [1, 2, 3, 4, 5, 6, 7, 8]
lastStep: workflow_complete
decisionsLocked: ['1.1+amendment', '1.2+amendment', '1.3', '1.4', '2', '3', '4', '5']
decisionsRemaining: []
validationGaps: ['FR45_partial_renderFinalSummary', 'FR50_partial_resumeFromStep']
inputDocuments:
  - product-brief-adi_s.md
  - prd.md
  - implementation-readiness-report-2026-05-05.md
workflowType: 'architecture'
project_name: 'adi_s'
user_name: 'Adi'
date: '2026-05-05'
---

> **Amendment — June 2026:** Lovable is **not used**. The guzmmelier-site base code was scaffolded in Lovable once, exported to Git, and abandoned to cut costs. Site changes are Cursor + Git (`guzmmelier-site`); adi_s render emits **`preview.html` only** (no `lovable_prompt.md`). FR30–32 and Decision 5 Lovable references in this document are historical. **Canonical:** `docs/platform-architecture.md`.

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

- **Hard fact/inference separation:** The system must never invent prices, materials, dimensions, edition counts, biography details, exhibitions, press, awards, or gallery history. Confirmed facts (Adi's input) and inferred positioning (Research output) must be distinguishable in the data model so QA can validate each appropriately.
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

- Language/runtime selection and AI SDK choice (PRD is implementation-agnostic by design). _Resolved in Step 3._
- Input directory schema (folder/file naming convention).
- Brand rules location and schema (file format consumed by the QA Agent and tone-aware Content Agent).
- Per-agent model selection (single shared model vs. specialized models per role).
- Preview rendering approach (static HTML template vs. lightweight UI framework).

## Starter Template Evaluation

### Primary Technology Domain

CLI tool — sequential AI-agent orchestration with one external write integration (Shopify Admin API) and one human-handoff output (Lovable prompt + HTML preview). Three commands: `run`, `push`, `validate`. Filesystem-as-contract persistence between agent stages.

### Starter Options Considered (May 2026)

| Option | Verdict | Reason |
|---|---|---|
| **oclif 4.23.0** (`npx oclif generate`) | Rejected | Heavy framework for a 3-command surface. Class-per-command structure adds ceremony. Worth its weight only if the tool grows to 20+ commands — `adi_s` will not. |
| **`pyronaur/command-template`** (Commander + Node 25 + Zod, March 2026) | Rejected | Closest shape match, but personal repo, ~3 months old, no maintenance commitment. Lock-in cost exceeds the value. |
| **citty 0.2.2** (UnJS) | Rejected | Pre-1.0; smaller training corpus → lower coding-agent reliability for an AI-developed project. |
| **cac** | Rejected | Tiny but narrow ecosystem; same agent-reliability concern. |
| **Commander.js + bespoke minimal scaffold** | **Selected** | Right-sized for the project; highest ecosystem maturity; explicit decisions documented in this doc rather than inherited from an opaque starter. |

### Selected Approach: Bespoke Minimal Scaffold (Commander.js + Native Node Tooling)

**Rationale for Selection:**

- **Right-sized.** Commander parses CLI args in ~30 lines for our 3 commands. The real architectural complexity lives in agents, persistence, and Shopify — not in CLI surface.
- **AI-implementer reliability.** Commander has the largest training-data footprint of any TS/Node CLI library (~200M weekly downloads). Coding agents produce more correct Commander code than they do with smaller-ecosystem alternatives. This aligns with the project's BMAD-driven, AI-developed nature.
- **No third-party starter lock-in.** Our architecture document is the source of truth, not a starter README. We deviate without paying a divergence cost.
- **Schema unification.** Zod is used both by the OpenAI SDK for structured-output parsing and by our inter-agent JSON contracts — one schema language end-to-end.
- **Zero-dependency env loading.** Node 20+ supports `node --env-file=.env` natively; no `dotenv` package needed.

### Initialization Command Sequence

This sequence is the foundation for the first implementation story.

```bash
mkdir adi_s && cd adi_s
npm init -y
npm install commander openai @shopify/shopify-api zod
npm install -D typescript tsx tsup vitest eslint prettier @types/node
npx tsc --init --target es2022 --module nodenext --moduleResolution nodenext --strict
```

After `npm init`, set `"type": "module"` in `package.json`.

### Architectural Decisions Locked by This Step

| Layer | Choice | Version (May 2026) |
|---|---|---|
| Runtime | Node.js LTS | 24.x (Active LTS through April 2027 + maintenance to April 2028) |
| Language | TypeScript, strict mode, ESM | 5.x |
| Module system | ESM (`"type": "module"`, `nodenext` resolution) | — |
| CLI argument parser | Commander.js | latest |
| AI client | OpenAI SDK | `openai` 6.36.0 (Zod-based structured outputs) |
| AI provider (MS1) | OpenAI / GPT only | — |
| Shopify client | `@shopify/shopify-api` | 13.0.0 (API version 2024-10+) |
| Schema validation | Zod | latest |
| Dev runner (no build step) | tsx | latest |
| Production build (packaging) | tsup | latest |
| Test framework | vitest | latest |
| Linter / formatter | eslint v9 (flat config) + prettier | — |
| Env loading | Node native `--env-file=.env` | no library |

### Decisions Explicitly NOT Made Here (Deferred to Step 4)

These belong to the architecture *on top of* the foundation, not the foundation itself:

- Agent abstraction shape (how the four agents are structured as code modules)
- Run-context persistence implementation (how `outputs/{artist}/{run_id}/` is read/written)
- Shopify client wrapper, retry strategy, and rate-limit handling
- Configuration file format for brand rules and prompt templates (YAML / TOML / JSON)
- Logging library and `run_log.md` writing strategy
- Preview HTML rendering approach (template strings vs. templating engine)
- Error taxonomy → exit code mapping
- Per-agent model selection (e.g., cheaper model for QA Agent)

**Note:** Project initialization using the command sequence above should be the first implementation story.

## Core Architectural Decisions

### Decision 1.1: Agent Abstraction Shape

> **Amended by Decision 5 (sub-decision #4 + amendment block):** Agent descriptor MAY include an optional `tools?: ResponsesAPITool[]` field for OpenAI's built-in tools (e.g. `web_search`). Research Agent uses this; Content/QA/Executor leave it unset.

**Decision:** Each agent is a plain-object **descriptor**; a single generic **runner function** (`runAgent`) does the scaffolding (load prompt → call OpenAI with structured output → validate → persist → log). All four agents (Research, Content, QA, Executor) use the runner. Non-AI artifacts (preview HTML, Lovable prompt) are produced by a **separate render step** that consumes the Executor's persisted JSON — they are not agent outputs and are not produced inside the runner.

This shape was chosen over (a) function-per-agent (rejected: ~70% scaffolding duplicated four times) and (b) class hierarchy with abstract base (rejected: OO ceremony in an otherwise functional ESM codebase). The descriptor pattern was further validated by a roundtable with the Architect, Senior Engineer, and Tech Writer agents; the safeguards below are direct outcomes of that review.

#### Locked Sub-Decisions

| # | Decision | Rationale |
|---|---|---|
| 1 | Pattern: descriptor + generic runner (`runAgent<TIn, TOut>`) | One function = one mock surface for tests; agent files stay declarative; prompts and brand rules live in data files (satisfies maintainability NFR) |
| 2 | OpenAI surface: **Responses API** (`client.responses.parse` + `zodTextFormat`), not Chat Completions | Cleaner Zod integration via `text: { format: zodTextFormat(...) }`; output read from `rsp.output_parsed` directly; we have no streaming or multi-provider needs |
| 3 | Schema language: **Zod v4**, imported as `import { z } from 'zod/v4'` project-wide | Matches OpenAI SDK 6.x helper integration; current major |
| 4 | Optional fields in agent output schemas: ALWAYS `.optional().nullable()` via `nullableOptional()` helper | OpenAI structured outputs reject bare `.optional()` at runtime — every property must be required or explicitly nullable in the underlying JSON Schema |
| 5 | Enforcement of #4: (a) `nullableOptional()` helper in `src/schemas/_helpers.ts`, (b) CI grep that bans `.optional()` not followed by `.nullable()` in `src/schemas/`, (c) `runAgent` normalizes `null → undefined` after parsing so consumers only ever see `T \| undefined` | Defense in depth; no single mechanism is enough |
| 6 | Generic typing: runner signature must use `z.infer<typeof descriptor.outputSchema>` (or Zod v4 `z4.output<T>`) — explicit cast required | TypeScript silently widens generic Zod schemas to `any` without it; this would invisibly break the entire benefit of typed agents |
| 7 | Retry on validation failure: **NO retry — fail fast** with `AgentError(name, 'validation_failed', cause)` | Validation failure = bug in prompt or schema, not a transient. Retry burns tokens and hides the bug. |
| 8 | Schema name passed to `zodTextFormat(schema, name)`: snake_case matching the agent name (`research_report`, `content_package`, `qa_report`, `shopify_payloads`) | One canonical agent name flows through descriptor field, schema, prompt template filename, and output filename |
| 9 | Non-AI rendering (preview HTML, Lovable prompt): separate `renderArtifacts()` step, NOT a `postProcess` hook on the Executor descriptor | Keeps the runner truly generic (no special cases). Also satisfies FR32 (visual direction override) trivially: re-run only `renderArtifacts()`, no AI calls |
| 10 | Failure-mode taxonomy thrown by `runAgent`: `no_parsed_output` (when `rsp.output_parsed === null`), `refusal` (when the model refuses), `validation_failed` (Zod parse threw inside the SDK), `network` (SDK transport error). All wrapped as `AgentError(agentName, kind, cause)` | Each failure mode has distinct test cases and distinct CLI exit-code mappings (decided in a later step) |
| 11 | Prompt template loading: read on first use, cached in a module-level `Map<path, string>` | Single-user CLI, sequential pipeline — disk I/O is noise; no need for build-time bundling at this scale |

#### Implementer Best Practices — OpenAI SDK 6.x (Responses API)

These are non-obvious gotchas surfaced from current docs. Do NOT deviate without revising this section.

1. **Use `client.responses.parse(...)`** — NOT `client.chat.completions.parse(...)`. They are different APIs with different result shapes.
2. **Pass the Zod schema via `text.format`**, not `response_format`:
    ```typescript
    const rsp = await client.responses.parse({
      model: agent.model,
      input: prompt,
      text: { format: zodTextFormat(agent.outputSchema, agent.schemaName) },
    });
    ```
3. **Read parsed output from `rsp.output_parsed`** — NOT `rsp.choices[0].message.parsed`. That's the Chat Completions shape.
4. **`rsp.output_parsed` can be `null`** when the model refuses or returns no content. Always check.
5. **The model refusal lives in a separate field** (`rsp.refusal` or equivalent in v6.x) — surface this as a distinct `AgentError` kind so QA-blocked behavior can react to it specifically.
6. **`zodTextFormat(schema, name)` requires a snake_case name argument.** Do not omit it. The name appears in the underlying JSON schema and can affect model behavior.

#### Implementer Best Practices — Zod v4

1. **Always import as `import { z } from 'zod/v4'`** — never `import { z } from 'zod'` (resolves to v3 in some configurations) and never mix `zod/v3` and `zod/v4` in the same file.
2. **Bare `.optional()` is BANNED in `src/schemas/`.** Use `nullableOptional()`:
    ```typescript
    import { z } from 'zod/v4';
    
    export function nullableOptional<T extends z.ZodTypeAny>(schema: T) {
      return schema.optional().nullable();
    }
    ```
3. **Generic functions accepting a Zod schema** must preserve type inference with an explicit cast:
    ```typescript
    function parseWith<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
      return schema.parse(data) as z.infer<T>;
    }
    ```
    Without the `as z.infer<T>` cast, TypeScript widens the result to `any` — silently.
4. **Schemas are pure data files.** No side effects, no I/O at module load, no environment branching.
5. **The CI grep check** runs in `npm test`:
    ```bash
    ! rg -n '\.optional\(\)(?!\.nullable\(\))' src/schemas/
    ```

#### Anatomy of an Agent (Worked Example)

This is the canonical shape for ALL four agents. To add or modify an agent, copy these four artifacts and change the contents — never invent a new shape. _(Tentative paths shown; finalized in Project Structure step.)_

**1. The descriptor — `src/agents/research.ts`**

```typescript
import { z } from 'zod/v4';
import type { AgentDescriptor } from '../runner/types.js';
import { ResearchInputSchema, ResearchReportSchema } from '../schemas/research.js';

export const researchAgent: AgentDescriptor<
  z.infer<typeof ResearchInputSchema>,
  z.infer<typeof ResearchReportSchema>
> = {
  name: 'research',
  inputSchema: ResearchInputSchema,
  outputSchema: ResearchReportSchema,
  schemaName: 'research_report',
  promptTemplatePath: 'prompts/research.md',
  model: 'gpt-5.5-medium',
  outputFile: 'research_report.json',
};
```

**2. The schema — `src/schemas/research.ts`**

```typescript
import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';

export const ResearchInputSchema = z.object({
  artistName: z.string(),
  socialLinks: z.array(z.string().url()),
  artistNotes: nullableOptional(z.string()),
});

export const ResearchReportSchema = z.object({
  artistBackground: z.object({
    confirmedFacts: z.array(z.string()),
    inferredPositioning: z.array(z.string()),
  }),
  visualStyle: z.array(z.string()),
  collectorAppeal: z.string(),
  pageMoodRecommendation: z.object({
    palette: z.array(z.string()),
    moodKeywords: z.array(z.string()),
    rationale: z.string(),
  }),
  dataConfidence: z.enum(['high', 'medium', 'low']),
  lowConfidenceReasons: nullableOptional(z.array(z.string())),
});
```

**3. The prompt template — `prompts/research.md`**

```markdown
You are the Research Agent for the Guzmmelier gallery.

Artist: {{artistName}}
Social/web presence: {{socialLinks}}
Founder notes: {{artistNotes}}

Investigate the artist's background, identify their visual style, and recommend
a page mood. Distinguish confirmed facts (from provided sources or notes) from
inferred positioning (your analysis). Never invent biography, exhibitions, or
press. If data is sparse, return dataConfidence: "low" with reasons.

Return a structured response matching the research_report schema.
```

Variables in `{{...}}` are interpolated from `inputSchema` fields. No other
sources. The template engine is documented in a later decision.

**4. The output — `runs/<run-id>/research_report.json`**

The Zod-validated `ResearchReportSchema` shape, written by `runAgent` after the
OpenAI call returns. Read by the Content agent at the start of the next stage.

#### Reference Implementation: `runAgent`

```typescript
import { z } from 'zod/v4';
import { zodTextFormat } from 'openai/helpers/zod';
import type { AgentDescriptor, RunContext } from './types.js';
import { AgentError } from './errors.js';
import { loadPrompt } from './prompts.js';
import { stripNulls } from './nulls.js';

export async function runAgent<TIn, TOut>(
  agent: AgentDescriptor<TIn, TOut>,
  input: TIn,
  ctx: RunContext,
): Promise<TOut> {
  agent.inputSchema.parse(input);
  const prompt = await loadPrompt(agent.promptTemplatePath, input);

  let rsp;
  try {
    rsp = await ctx.openai.responses.parse({
      model: agent.model,
      input: prompt,
      text: { format: zodTextFormat(agent.outputSchema, agent.schemaName) },
    });
  } catch (cause) {
    throw new AgentError(agent.name, 'network_or_sdk', cause);
  }

  if (rsp.refusal) {
    throw new AgentError(agent.name, 'refusal', rsp.refusal);
  }
  if (rsp.output_parsed == null) {
    throw new AgentError(agent.name, 'no_parsed_output', rsp);
  }

  const normalized = stripNulls(rsp.output_parsed) as TOut;
  await ctx.persistence.writeJson(agent.outputFile, normalized);
  return normalized;
}
```

`stripNulls` recursively replaces `null` with `undefined` so consumers of agent
outputs only ever see `T | undefined` — never `T | null | undefined`.

#### Implications Locked by This Decision

- The Executor agent produces ONLY `shopify_payloads.json`. The preview HTML and Lovable prompt are produced by a separate `renderArtifacts()` step (decided in a later step), reading the JSON.
- Visual direction override (FR32) re-runs `renderArtifacts()` only — no AI tokens spent.
- All four agents are independently unit-testable by injecting a stub `OpenAI` whose `responses.parse` returns a canned `{ output_parsed }`.
- Adding a fifth agent (post-MS1) is one descriptor + one schema + one prompt template — no runner changes.

#### Open Items Still Deferred

- Inter-agent schema design (full shapes for `ContentPackage`, `QAReport`, `ShopifyPayloads`, fact-vs-inference tagging) — Decision 1.2
- `RunContext` and persistence implementation — Decision 1.3
- Per-agent model selection — Decision 1.4
- Prompt template engine (interpolation syntax) — Decision 3
- `manifest.json` for run directories — Decision 1.3

### Decision 1.2: Inter-agent JSON Schemas

> **Amended by Decision 5 (sub-decision #5 + amendment block):** `ResearchReportSchema.factSources.inferredAnalysis` gains a required `designLanguageImagery: Array<{ url, sourceDescription, citation, rationale, type, confidence }>` field for web-search-discovered Lovable design-language reference imagery. Other schemas unchanged.

**Decision:** Each agent's input and output is defined by Zod v4 schemas living in `src/schemas/`. Cross-cutting types are defined once in `src/schemas/shared.ts` and reused. The fact-vs-inference distinction (a hard PRD constraint) is encoded **structurally** — every agent output schema separates `verifiedFacts` from `inferredAnalysis` at the top level, with `.describe()` annotations consumed by the LLM. The Content Agent carries both blocks forward unchanged as `factSources` and adds its own `generatedCopy`. QA's validation becomes mechanical: scan `generatedCopy.*` for factual claims, verify each is traceable to `factSources.verifiedFacts`.

This pattern was chosen over discriminated unions / tagged claims (rejected: more LLM tokens, less reliable production, `oneOf` complexity in the JSON schema) and over a single mega-schema file (rejected: poor implementer ergonomics).

#### Locked Sub-Decisions

| # | Decision | Rationale |
|---|---|---|
| 1 | **File organization:** one schema file per agent + `shared.ts` + `_helpers.ts`, all under `src/schemas/` | Standard TS layout; one canonical location per schema; matches the "one canonical agent name" rule by file path |
| 2 | **Fact-vs-inference encoding:** structural separation by named blocks (`verifiedFacts`, `inferredAnalysis`, `generatedCopy`, `factSources`); NO discriminated unions, NO per-claim tagging | Simple for the LLM to produce; clean JSON Schema (no `oneOf`); QA validates by structural scan |
| 3 | **Cross-agent type sharing:** `shared.ts` defines `PurchaseMode`, `SocialLink`, `SourceQuote`, `PageMood`, `Image`, `ProductInput`, `ProductCopy`, `SEOFields` | Used by 2+ schemas; defining once prevents string drift; per-product purchase mode (FR52) becomes type-checked |
| 4 | **Schema metadata:** every field uses `.describe()` for purpose-of-field guidance the LLM can read; `.meta()` for any non-LLM annotations | OpenAI propagates descriptions into the JSON Schema sent to the model — descriptions meaningfully change output quality. Field-level constraints live here; tone/voice instructions live in prompt templates. |
| 5 | **Per-schema versioning:** none for MS1; a single `schemaVersion` string is recorded in `manifest.json` (Decision 1.3) | Single user, append-only run dirs, no migrations needed at this scale |
| 6 | **`shape` reuse for pass-through fields:** when one schema embeds another's section verbatim (e.g. `ContentPackage.factSources`), use `OtherSchema.shape.someField` rather than redefining | Single source of truth; refactors to one schema propagate automatically; refactor compiles or it breaks loudly |
| 7 | **Required vs. optional discipline:** prefer required fields with sensible default content (e.g. empty arrays); use `nullableOptional()` only when "not applicable" is meaningfully different from "empty" | Forces the LLM to commit to a shape; reduces null-checks downstream; aligned with Winston's "make the schema honest" principle |

#### Implementer Best Practices — Zod v4 Schema Authoring

1. **Use `.describe()` on every field that needs an LLM behavior.** Treat field descriptions as part of the prompt:
    ```typescript
    artistStory: z.string().describe(
      'Premium gallery voice. 2–4 paragraphs. Every factual claim must trace to factSources.verifiedFacts. Never invent exhibitions, awards, or biographical details.'
    )
    ```
2. **For pass-through fields, reuse `.shape` rather than copy-paste:**
    ```typescript
    factSources: z.object({
      verifiedFacts: ResearchReportSchema.shape.verifiedFacts,
      inferredAnalysis: ResearchReportSchema.shape.inferredAnalysis,
    })
    ```
3. **Strict mode requires `additionalProperties: false`.** Zod v4's `z.object({...}).strict()` produces this automatically; `zodTextFormat` applies strict by default. Do NOT use `.passthrough()` or `.catchall()` in agent output schemas.
4. **Enums beat free strings.** When a field has known categorical values (`status`, `severity`, `purchaseMode`, `confidence`), use `z.enum()` — better LLM compliance and exhaustive checks downstream.
5. **`z.string().url()`, `z.string().max(N)`, `z.number().positive()` etc. are read by the model.** Use them; they reduce malformed outputs.
6. **Don't use `z.unknown()` or `z.any()` in agent schemas.** Forces a typed shape end-to-end.
7. **`z.array(...)` always allowed empty unless you add `.min(1)`.** Be explicit about min lengths where they matter (e.g., a product must have at least one image: `z.array(Image).min(1)`).

#### Implementer Best Practices — OpenAI Structured Outputs JSON Schema Constraints

These are constraints OpenAI's structured-output API imposes on the underlying JSON Schema. Zod v4 + `zodTextFormat` produces a compliant schema in most cases, but these are the gotchas to know:

1. **Every object must close** (`additionalProperties: false`). `zodTextFormat` does this automatically; do not undo it.
2. **Every property must be required OR explicitly nullable.** Bare `.optional()` produces a non-required property without `null` in the type union → API rejects it. `nullableOptional()` solves this.
3. **Root must be an object.** Top-level arrays/primitives are not supported. All four agent output schemas are `z.object({...})` at the root.
4. **Limited `format` support.** `z.string().url()`, `z.string().email()`, `z.string().uuid()` work. Less common formats (e.g. `z.string().regex(...)` with complex patterns) may be silently dropped.
5. **No recursion.** None of our schemas need it.
6. **Discriminated unions ARE supported** (compile to `oneOf`), but produce more brittle outputs. We avoid them per Decision 1.2 sub-#2.
7. **`z.record(z.string(), ...)` (open-ended map types) NOT supported in strict mode.** Use a known set of named fields instead.

#### Schema File Layout

```
src/schemas/
  _helpers.ts       # nullableOptional(), schema utilities
  shared.ts         # cross-cutting types (PurchaseMode, ProductInput, etc.)
  input.ts          # InputDirectory schema (for `validate` command)
  research.ts       # ResearchInputSchema, ResearchReportSchema
  content.ts        # ContentInputSchema, ContentPackageSchema
  qa.ts             # QAInputSchema, QAReportSchema
  shopify.ts        # ExecutorInputSchema, ShopifyPayloadsSchema
```

#### Canonical Schema Sketches

These are normative starting shapes. Field additions/refinements during implementation are expected; the *structural pattern* (verified/inferred separation, pass-through via `.shape`, `.describe()` annotations) is fixed.

**`src/schemas/shared.ts`**

```typescript
import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';

export const PurchaseMode = z.enum(['priced', 'contact_for_price']);

export const SocialLink = z.object({
  platform: z.string(),
  url: z.string().url(),
});

export const SourceQuote = z.object({
  text: z.string(),
  sourceUrl: z.string().url(),
}).describe('A direct quote with verifiable URL. Used as evidence for verified facts.');

export const PageMood = z.object({
  palette: z.array(z.string()),
  moodKeywords: z.array(z.string()),
  rationale: z.string(),
});

export const Image = z.object({
  filename: z.string(),
  altText: nullableOptional(z.string()),
  order: z.number().int().nonnegative(),
});

export const ProductInput = z.object({
  productSlug: z.string(),
  name: z.string(),
  images: z.array(Image).min(1),
  purchaseMode: PurchaseMode,
  price: nullableOptional(z.number().positive()),
  dimensions: nullableOptional(z.string()),
  material: nullableOptional(z.string()),
  editionInfo: nullableOptional(z.string()),
}).describe('Founder-provided product data. Treated as verified ground truth.');

export const SEOFields = z.object({
  metaTitle: z.string().max(70),
  metaDescription: z.string().max(160),
  tags: z.array(z.string()),
});

export const ProductCopy = z.object({
  productSlug: z.string(),
  title: z.string().describe('Premium, non-generic. SEO-aware.'),
  description: z.string().describe(
    'For priced items: emphasize accessibility and edition details. For contact_for_price: emphasize exclusivity and the collector experience. Never invent dimensions, material, or edition count not present in factSources.'
  ),
  ctaCopy: z.string().describe(
    'For priced: action-oriented, exact phrasing "Add to Cart" (per brand standard). For contact_for_price: inquiry-oriented, exact phrasing "Inquire About This Piece" (per brand standard).'
  ),
  seo: SEOFields,
  purchaseMode: PurchaseMode.describe(
    'MUST match the corresponding ProductInput.purchaseMode. QA validates this.'
  ),
});
```

**`src/schemas/research.ts`**

```typescript
import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';
import { SocialLink, SourceQuote, PageMood, ProductInput } from './shared.js';

export const ResearchInputSchema = z.object({
  artistName: z.string(),
  socialLinks: z.array(SocialLink),
  founderNotes: nullableOptional(z.string()),
  products: z.array(ProductInput),
});

export const ResearchReportSchema = z.object({
  verifiedFacts: z.object({
    artistName: z.string(),
    publicSocialLinks: z.array(SocialLink),
    quotedFromArtist: z.array(SourceQuote),
    founderProvidedNotes: nullableOptional(z.string()),
  }).describe(
    'Facts traceable to founder input or quoted directly from public artist materials. NEVER add unverified items here. If a biographical detail cannot be sourced, omit it.'
  ),

  inferredAnalysis: z.object({
    visualStyle: z.array(z.string()).describe('Style keywords inferred from visual evidence.'),
    collectorAppeal: z.string().describe('Your interpretation of who this work appeals to and why.'),
    pageMoodRecommendation: PageMood,
  }).describe(
    'Your analysis based on observed visual evidence. These are clearly interpretations, not factual claims about the artist.'
  ),

  dataConfidence: z.enum(['high', 'medium', 'low']),
  lowConfidenceReasons: nullableOptional(z.array(z.string())).describe(
    'Required when dataConfidence is medium or low. Specific gaps that limit the report.'
  ),
});
```

**`src/schemas/content.ts`**

```typescript
import { z } from 'zod/v4';
import { ProductCopy, SEOFields } from './shared.js';
import { ResearchReportSchema } from './research.js';

export const ContentInputSchema = z.object({
  research: ResearchReportSchema,
  founderInput: z.object({
    artistName: z.string(),
    products: z.array(z.object({ productSlug: z.string(), name: z.string() })),
  }),
});

export const ContentPackageSchema = z.object({
  factSources: z.object({
    verifiedFacts: ResearchReportSchema.shape.verifiedFacts,
    inferredAnalysis: ResearchReportSchema.shape.inferredAnalysis,
  }).describe(
    'Pass-through from Research. NEVER modify these fields. Reference only when generating copy.'
  ),

  generatedCopy: z.object({
    artistStory: z.string().describe(
      'Premium gallery voice. 2–4 paragraphs. Every factual claim must trace to factSources.verifiedFacts. Never invent exhibitions, awards, or biographical details. If specific facts are sparse, write around them with style/medium analysis from factSources.inferredAnalysis (clearly framed as interpretation).'
    ),
    artistShortBio: z.string().describe('1–2 sentences. Same fact-discipline as artistStory.'),
    products: z.array(ProductCopy),
    artistSeo: SEOFields,
  }).describe(
    'Generated marketing copy. Every factual claim about the artist (biography, exhibitions, materials, dimensions, edition counts) MUST be supported by factSources.verifiedFacts. Inferences from factSources.inferredAnalysis must be framed as interpretation, not fact.'
  ),
});
```

**`src/schemas/qa.ts`**

```typescript
import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';
import { ContentPackageSchema } from './content.js';

export const QAInputSchema = z.object({
  contentPackage: ContentPackageSchema,
  brandRules: z.object({
    voicePrinciples: z.array(z.string()),
    bannedPhrases: z.array(z.string()),
    requiredCapabilities: z.array(z.string()),
  }),
});

export const QAFinding = z.object({
  target: z.string().describe('JSONPath-like reference, e.g. "generatedCopy.products[0].description".'),
  category: z.enum(['fabrication', 'tone', 'completeness', 'mode_consistency', 'other']),
  severity: z.enum(['info', 'warning', 'block']),
  message: z.string().describe('Actionable explanation of the issue.'),
  suggestedFix: nullableOptional(z.string()),
});

export const QAReportSchema = z.object({
  status: z.enum(['pass', 'warning', 'blocked']).describe(
    'pass: no issues. warning: issues exist but downstream may proceed. blocked: severity=block found, downstream MUST NOT proceed.'
  ),
  findings: z.array(QAFinding),
  summary: z.string().describe('One-paragraph human-readable summary for the CLI review output.'),
});
```

**`src/schemas/shopify.ts`** (Executor output — Shopify draft product payloads)

```typescript
import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';
import { PurchaseMode, Image, SEOFields } from './shared.js';
import { ContentPackageSchema } from './content.js';

export const ExecutorInputSchema = z.object({
  contentPackage: ContentPackageSchema,
  qaReport: z.object({ status: z.enum(['pass', 'warning']) }),
  shopifyConfig: z.object({
    defaultVendor: z.string(),
    artistCollectionPrefix: z.string(),
    metafieldNamespace: z.string(),
  }),
});

export const ShopifyMetafield = z.object({
  namespace: z.string(),
  key: z.string(),
  type: z.enum(['single_line_text_field', 'multi_line_text_field', 'number_decimal', 'number_integer', 'json']),
  value: z.string(),
});

export const ShopifyProductPayload = z.object({
  productSlug: z.string().describe('Stable local id; matches ProductInput.productSlug. Used for idempotency.'),
  title: z.string(),
  bodyHtml: z.string(),
  vendor: z.string(),
  productType: z.string(),
  tags: z.array(z.string()),
  images: z.array(Image),
  purchaseMode: PurchaseMode,
  price: nullableOptional(z.string()).describe(
    'Decimal as string per Shopify Admin API. Required when purchaseMode=priced. Null when contact_for_price.'
  ),
  metafields: z.array(ShopifyMetafield),
  collectionHandle: z.string(),
  seo: SEOFields,
});

export const ShopifyPayloadsSchema = z.object({
  artistSlug: z.string(),
  artistCollection: z.object({
    handle: z.string(),
    title: z.string(),
    bodyHtml: z.string(),
    metafields: z.array(ShopifyMetafield),
  }),
  products: z.array(ShopifyProductPayload),
});
```

#### Implications Locked by This Decision

- **Per-product purchase mode (FR52) is type-checked end-to-end.** `PurchaseMode` enum flows from `ProductInput` → `ProductCopy` → `ShopifyProductPayload`. No string drift. QA's mode-consistency check is `productInput.purchaseMode === productCopy.purchaseMode`.
- **Content Agent cannot accidentally drop facts.** `factSources` is a required pass-through. The Zod schema rejects outputs that omit it.
- **QA's validation surface is mechanical.** Iterate `generatedCopy.products[]`, scan each `description` and `title` against `factSources.verifiedFacts.*`. Specific implementation deferred, but the schema gives QA exactly the inputs it needs.
- **Visual direction override (FR32) is now even more decoupled.** The render step reads `factSources.inferredAnalysis.pageMoodRecommendation` (or an override) plus `generatedCopy`. No agent re-runs.
- **The `validate` command's input schema (`src/schemas/input.ts`)** uses `ProductInput` from `shared.ts` — same shape, different consumer. Single source of truth for product structure.

#### Open Items Still Deferred to Later Decisions

- `RunContext` type and persistence interface — Decision 1.3
- `manifest.json` shape — Decision 1.3
- Per-agent model selection (e.g. cheaper model for QA) — Decision 1.4
- Brand rules file format (the data behind `QAInputSchema.brandRules`) — Decision 3
- Prompt template engine and interpolation syntax — Decision 3
- Shopify metafield namespace + key conventions (`metafields[].namespace`, `.key` values) — Decision 2 (External Integrations)

#### Author Confirmations & Pending Reviews

These are non-code commitments captured during Decision 1.2 that bind the implementation but require human action before or during Story 1.

**Confirmed by Adi (locked):**

- **Purchase modes for MS1:** exactly two — `priced` and `contact_for_price`. No `auction`, `sold`, `reserved`, or `pre-order` modes in MS1. Adding more later requires schema changes affecting every agent.
- **SEO field length limits:** `metaTitle.max(70)`, `metaDescription.max(160)`. These apply across all agent outputs and Shopify payloads.
- **QA gate semantics:** `pass` and `warning` both allow the pipeline to proceed; only `blocked` halts. Warnings are surfaced in the CLI review summary.
- **CTA phrasing per purchase mode:** exact strings `"Add to Cart"` (priced) and `"Inquire About This Piece"` (contact_for_price), per PRD. Encoded into `ProductCopy.ctaCopy` schema description.

**Pending — must complete before MS1 Story 1 (implementation start):**

- **Schema-description prompt review.** Every `.describe()` string in `src/schemas/*.ts` is part of the prompt the LLM receives. Adi must review each one as a prompt (not as code) and confirm or rewrite. Owner: Adi + Architect, jointly. Estimated effort: ~20 minutes review pass.
- **Brand rules document (Decision 3 dependency).** Decision 1.2's QA schema references `brandRules.voicePrinciples`, `brandRules.bannedPhrases`, `brandRules.requiredCapabilities`. Without a populated brand rules file, both the Content Agent and the QA Agent will guess what "premium gallery voice" means, producing inconsistent rejections and approvals across runs. This is the single most likely source of high QA-rejection rates in early MS1 testing. Owner: Adi, with Tech Writer/UX support. Cannot be deferred past Decision 3.

### Decision 1.3: Run Context & Persistence

**Decision:** A single plain-object `RunContext` is built at CLI start and threaded through every agent. Persistence is a small schema-aware service (`writeJson`, `readJson`, `writeText`, `appendText`, `exists`) that validates against a Zod schema on every read AND every write. All file writes are atomic (write to `.tmp`, rename into place). Run directories are append-only and uniquely named (`run_YYYYMMDD_HHMMSS_xxxx`). A `manifest.json` written-on-start, updated-per-stage, finalized-on-end is the single source of truth for "what happened in this run."

This pattern was chosen for crash resilience (any halted run is fully inspectable on disk), for testability (every dependency is injected), and for boring-tech reasons (plain JSON files, plain TypeScript objects, atomic POSIX rename — no databases, no DI frameworks).

#### Locked Sub-Decisions

| # | Decision | Rationale |
|---|---|---|
| 1 | **`RunContext` shape:** plain TS object built once at CLI start. Carries `runId`, `artistSlug`, `paths`, `config`, `openai`, `persistence`, `logger`. Threaded into every agent and the render step. | One construction site; tests inject fakes for `openai` and `persistence`. No global state. |
| 2 | **Persistence interface:** `PersistenceClient` with `writeJson<T>`, `readJson<T>`, `writeText`, `appendText`, `exists`. `writeJson` and `readJson` take a `z.ZodType<T>` and validate. | Schema validation on every disk-touch is defense in depth: corrupted/tampered files fail loudly at the boundary, not deep inside an agent. |
| 3 | **Atomic writes:** all file writes go through `fs.writeFile(${path}.tmp)` followed by `fs.rename(${path}.tmp, path)`. The temp suffix is per-write, never reused. | Crash during a write leaves the previous version intact. Standard POSIX guarantee. |
| 4 | **Run id format:** `run_YYYYMMDD_HHMMSS_xxxx`, where `xxxx` is 4 lowercase hex characters from `crypto.randomBytes(2).toString('hex')`. | Sortable in `ls`, readable in file browser, collision-free even within the same second. |
| 5 | **Run directory layout:** as specified in the directory tree below. Append-only — no run dir is ever modified or deleted by the system. | PRD constraint; supports inspection of historical runs and crash recovery. |
| 6 | **`manifest.json` lifecycle:** created on `run` start with `status: 'in_progress'`. After each agent completes, `agentExecutions[]` is appended atomically. On run end, `status`, `completedAt`, and `exitCode` are finalized. | Crash-resilient debugging: an interrupted run leaves a manifest pinned at its last successful state. |
| 7 | **Outputs root path:** defaults to `./outputs/` (relative to CWD) but is overridable via config file (`outputsRoot` setting) and CLI flag (`--outputs-root <path>`). | Personal tool; sensible default; configurable for future flexibility. |
| 8 | **Auto-cleanup of old runs:** **NOT in MS1.** Append-only is the contract. Deferred to MS1b (`adi_s clean --retain-last N` or similar). | Confirmed by Adi. Real disk pressure won't appear at MS1 scale. |
| 9 | **Concurrent-run protection:** **NOT in MS1.** No file locking, no PID files, no exclusion. Two parallel `adi_s run` invocations would create distinct run dirs but both compete for OpenAI quota. | Confirmed by Adi. Single-user tool; "don't do that" is a sufficient policy. |
| 10 | **Input digest:** SHA-256 over a stable serialization of (relative path, file size, binary content) for every file under the input directory. Recorded in `manifest.json`. | Reproducibility check across runs of the same artist; cheap to compute at MS1 scale. |
| 11 | **`run_log.md` content:** a human-readable timeline written line-by-line as the run progresses. Detailed structure decided in the Logging decision (later step). | Placeholder; the file exists and is appended-to from day one. |

#### Final Run Directory Layout

```
outputs/                                       # default ./outputs/, overridable via config
  <artist-slug>/                               # e.g. elena-voss
    run_<YYYYMMDD>_<HHMMSS>_<xxxx>/            # e.g. run_20260507_175400_a3f1
      manifest.json                            # written first, updated per stage
      research_report.json                     # ResearchReportSchema (Research Agent)
      content_package.json                     # ContentPackageSchema (Content Agent)
      qa_report.json                           # QAReportSchema (QA Agent)
      shopify_payloads.json                    # ShopifyPayloadsSchema (Executor Agent)
      preview.html                             # rendered (non-AI) from shopify_payloads
      lovable_prompt.md                        # rendered (non-AI) from shopify_payloads
      run_log.md                               # human-readable timeline
```

#### `manifest.json` Schema

```typescript
import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';

export const ManifestSchema = z.object({
  schemaVersion: z.literal('1'),
  runId: z.string(),
  artistSlug: z.string(),
  startedAt: z.string().describe('ISO 8601 UTC'),
  completedAt: nullableOptional(z.string()),
  status: z.enum([
    'in_progress',
    'success',
    'qa_blocked',
    'failed',
    'validation_failed',
  ]),
  exitCode: nullableOptional(z.number().int()),
  app: z.object({
    appVersion: z.string(),
    nodeVersion: z.string(),
  }),
  inputDigest: z.string().describe('SHA-256 of input directory tree'),
  agentExecutions: z.array(
    z.object({
      name: z.enum(['research', 'content', 'qa', 'executor']),
      startedAt: z.string(),
      completedAt: z.string(),
      model: z.string(),
      outputFile: z.string(),
      status: z.enum(['success', 'failed']),
      error: nullableOptional(z.string()),
      tokensUsed: nullableOptional(z.number().int().nonnegative()),
    })
  ),
});
```

#### Failure Semantics

| Failure | What halts | What's on disk | Manifest status | Exit code |
|---|---|---|---|---|
| Disk full / permission denied | Pipeline halts at the failing write | All previous agent outputs intact | `failed` with error string on the agent | `3` (push) or `1` (run, treated as system error — TBD in error-taxonomy decision) |
| OpenAI network/timeout | Pipeline halts at the failing agent | Previous agent outputs intact | `failed` with `network_or_sdk` error | TBD in error taxonomy |
| OpenAI refusal | Pipeline halts at the agent | Previous agent outputs intact | `failed` with `refusal` error | TBD |
| Schema validation on read fails | Pipeline halts at the next agent's read | Previous agent outputs intact (corrupted file is preserved for inspection) | `failed` with `validation_failed` | `1` |
| QA returns `blocked` | Pipeline halts cleanly (not a system failure) | All artifacts through QA on disk | `qa_blocked` | `2` |
| Ctrl+C mid-run | Pipeline stops where it was | Whatever completed is on disk | Stays at `in_progress` | none (process killed) |
| Atomic-write crash | Latest write may not have happened | Previous valid file is intact (rename is atomic) | Stays at `in_progress` | none (process killed) |

#### Implementer Best Practices — File I/O & Persistence

1. **Never call `fs.writeFile` directly.** Always go through `PersistenceClient.writeJson` / `writeText`. The atomic-write + schema-validation contract lives there.
2. **Never call `fs.readFile` for run-dir files directly.** Always go through `PersistenceClient.readJson(filename, schema)`. The schema check at the boundary catches drift instantly.
3. **`writeText` and `appendText` are unvalidated** — used only for `run_log.md`. No JSON schema applies.
4. **Manifest writes are special-cased**: `PersistenceClient` exposes `updateManifest(updater: (m: Manifest) => Manifest)` which reads, transforms, validates, and atomically writes. Agents never construct a manifest themselves; they call helpers like `recordAgentExecution(name, started, completed, model, status)`.
5. **Filenames are constants exported from `src/schemas/<area>.ts`** — never string literals scattered across the codebase. The schema file owns the filename it produces.
6. **The `runId` and `paths.runDir` MUST be created before any agent runs.** If directory creation fails, the run never starts (validation failure, exit code 1).
7. **Use `fs.promises` (not callback-style `fs`).** Project is fully async/await.

#### Implications Locked by This Decision

- **Crash resilience is structural.** Any halted run is a complete inspectable artifact on disk. There's no "in-memory state lost" failure mode.
- **Re-running is always safe.** Each `adi_s run` creates a fresh directory; no run ever modifies a previous run.
- **Test boundary is clean.** Inject a fake `PersistenceClient` (in-memory `Map<filename, parsed>`) and a fake `OpenAI`. Every agent and the runner are testable without touching disk.
- **The CLI's final review summary is just a friendly read of `manifest.json`** plus the relevant report files. No bespoke CLI state.
- **Schema-on-read** means an out-of-band edit to `research_report.json` (e.g., a human tweaking it before re-running QA) will be rejected if it breaks the schema. This is a feature, not a bug — but worth knowing when manual debugging.

#### Open Items Still Deferred

- Per-agent model selection — Decision 1.4
- Brand rules file format — Decision 3
- Prompt template engine — Decision 3
- Logging library and `run_log.md` line format — Decision 4
- Error taxonomy → CLI exit code mapping (the TBDs in the failure-semantics table) — Decision 4
- Render step for `preview.html` and `lovable_prompt.md` — Decision 5
- Shopify metafield specifics, retry, rate-limit — Decision 2

### Decision 1.4: Per-Agent Model Selection

**Decision:** All four agents (Research, Content, QA, Executor) use a single OpenAI model, **`gpt-5.4`** (May 2026 production-tier flagship). The descriptor pattern from Decision 1.1 structurally supports per-agent model overrides, but no override is used in MS1. Model identifier is sourced from a single config block (`config.models.default`); no agent file hardcodes a model string. Per-agent model used is recorded in `manifest.json` (per the schema locked in Decision 1.3) so any future specialization is auditable.

This was chosen over (a) tiered specialization (rejected for MS1: introduces multiple model behaviors to characterize before run logs reveal a real problem) and (b) frontier-tier `gpt-5.5` (rejected: its premium reasoning chains don't measurably improve bounded structured-output workloads like ours, and may slow agents down).

#### Locked Sub-Decisions

| # | Decision | Rationale |
|---|---|---|
| 1 | Single model used by all four agents in MS1 | One model = one set of failure modes; debugging "QA seems off" has one fewer dimension to consider |
| 2 | Model: **`gpt-5.4`** | Production sweet spot in May 2026 lineup; handles inferential Research and creative Content without paying frontier-tier `gpt-5.5` cost; comfortably handles QA verification and Executor JSON transformation |
| 3 | Sourced from `config.models.default` (single config field). Agent descriptors read this value at construction time | One edit to swap; auditable in version control; no scattered string literals |
| 4 | Per-agent override is structurally supported (descriptor `.model` field) but **not used in MS1** | The descriptor pattern from Decision 1.1 preserves the option to specialize later by changing one or two strings |
| 5 | `manifest.json` records the actual `model` string per agent execution | Already locked in Decision 1.3 schema (`agentExecutions[].model`); provides an audit trail if specialization is ever needed |
| 6 | Re-evaluation trigger: only if QA-rejection rate or copy quality issues appear across multiple artists in run logs | Avoids preemptive optimization; data-driven rather than schedule-driven |
| 7 | NOT in MS1: per-agent model selection, model-by-purchase-mode tiering, dynamic model selection | Rejected to keep MS1 surface minimal |

#### Implementer Best Practices — Model Configuration

1. **One source of truth.** The model string lives in exactly one place: `config.models.default`. Agent descriptor files reference `config.models[descriptor.name] ?? config.models.default` so future per-agent override is a single config edit.
2. **No model string literals in `src/agents/*.ts`.** A CI grep for `'gpt-` in agent files (excluding test files) is part of the project's lint pass.
3. **`config.models.default` is required.** Missing or empty value fails validation at CLI start (exit code 1), before any run directory is created.
4. **The model string is recorded verbatim** in `manifest.json` per agent execution. Don't normalize or shorten it — the audit trail must reflect exactly what was sent to OpenAI.
5. **When testing**, inject a fake `OpenAI` client (per Decision 1.1); the model string is irrelevant to test behavior. Tests do NOT verify model identity.

#### Implications Locked by This Decision

- **MS1 token cost is predictable.** With `gpt-5.4` ($2.50/$15 per 1M tokens) at our expected per-artist token footprint (~80–150K input, ~30–60K output across four agents), each artist run costs single-digit dollars at most. Acceptable for the personal-tool use case.
- **Specialization is preserved as a future move, not a current cost.** The descriptor + config pattern means the day we want to drop QA to `gpt-5.4-mini` (or upgrade Content to `gpt-5.5`), it's a config-file diff with no agent-code change.
- **Failure-mode debugging is one-dimensional in the model axis.** When run logs show "Content Agent produced odd phrasing," there's no "is it the model or the prompt" ambiguity — it's the prompt or the brand rules.
- **Manifest audit trail is consistent across MS1 runs.** All four `agentExecutions[].model` values will read `gpt-5.4`. Diffing manifests across runs surfaces only prompt or schema drift, not model drift.

#### Open Items Still Deferred

- Brand rules file format and prompt template engine — Decision 3
- Logging library and `run_log.md` line format — Decision 4
- Error taxonomy → CLI exit code mapping — Decision 4
- Render step for `preview.html` and `lovable_prompt.md` — Decision 5
- Shopify metafield specifics, retry, rate-limit — Decision 2

### Decision 2: External Integrations — Shopify Admin API

**Decision:** Shopify is the only external write integration in MS1. All Shopify access goes through a single `ShopifyClient` wrapper (mirroring `PersistenceClient` from Decision 1.3) that uses the GraphQL Admin API (version `2026-01`) via `@shopify/shopify-api` v13's custom-store-app session. `push` is **create-only with skip-if-exists**: idempotency is keyed by an `adi_s.product_slug` metafield, looked up via `productByIdentifier`. Products are always created with `status: DRAFT`; the artist collection auto-publishes to Online Store. **All Shopify-bound images come from local files supplied by Adi in the input directory** and are uploaded via Shopify's staged-upload flow. The wrapper writes a `push_log.json` to the run dir as it progresses, mirroring the manifest lifecycle. Push failures partial-progress safely: re-running `push` against the same run dir reads the log and skips already-completed items.

This was chosen over (a) REST Admin API (rejected: legacy since Oct 2024, GraphQL is the forward path), and (b) update-on-push semantics (deferred to MS1b: opens hard conflict-resolution questions without enough run-data to design well).

> **Out of scope for Decision 2:** AI-discovered imagery (web search of artist name, Instagram links, etc.) is a **Lovable-output concern**, not a Shopify concern. That imagery does not flow into Shopify; it informs the Lovable design-language reference embedded in `lovable_prompt.md`. See **Decision 5** (render step) and a future amendment to Research Agent capabilities.

#### Locked Sub-Decisions

| # | Decision | Rationale |
|---|---|---|
| 1 | **API surface:** GraphQL Admin API only. No REST anywhere in the codebase. | REST is legacy as of Oct 2024. Mixing surfaces fragments rate-limit accounting and doubles the failure surface. |
| 2 | **API version pin:** `2026-01` (config field `shopify.apiVersion`). Re-evaluate quarterly. | Latest stable as of May 2026. SDK v13 supports it. Pinning is critical: API version drift silently breaks mutations (`status: DRAFT` enum changes, etc.). |
| 3 | **SDK:** `@shopify/shopify-api` v13.0.0+ with `isCustomStoreApp: true`. Session via `shopify.session.customAppSession(<storeDomain>)`. | Locked in Step 3. v13 is current; v13 dropped support for API versions older than 2024-10, which we don't need. |
| 4 | **App registration path:** Custom app via **Shopify Dev Dashboard** (`partners.shopify.com` Dev Dashboard). The legacy "Apps and sales channels → Develop apps" admin path is **closed for new apps as of Jan 1, 2026**. Required scopes: `write_products`, `read_products`. | Setup gotcha that affects MS1 Story 1's setup checklist. Existing custom apps continue to work, but a fresh install for a new developer must use Dev Dashboard. |
| 5 | **Auth & secrets:** `.env` carries `SHOPIFY_STORE_DOMAIN` (e.g. `mygallery.myshopify.com`), `SHOPIFY_ADMIN_API_ACCESS_TOKEN`, `SHOPIFY_API_SECRET_KEY`. Loaded at `push` start. Missing/empty values fail before any network call (CLI exit `3`, not `1` — push-specific failure). | `.env` is the locked secret-loading pattern. Failing before network = no half-state on remote. |
| 6 | **Client wrapper interface:** `ShopifyClient` in `src/shopify/client.ts`. Methods: `findOrCreateCollection`, `findProductBySlug`, `stageImageUpload`, `createProductDraft`, `assignProductToCollection`, `setProductMetafields`, `ensureMetafieldDefinitions`. The wrapper composes SDK calls; `push` and tests never touch the SDK directly. | One DI surface. Testable. Failure modes localized. Mirrors Decision 1.3's `PersistenceClient` shape. |
| 7 | **Idempotency strategy:** Metafield-based custom ID. Each product carries `adi_s.product_slug = <productSlug>` (where `<productSlug>` is the stable id from `ShopifyProductPayload.productSlug`). Lookup via `productByIdentifier(identifier: { customId: { namespace: "adi_s", key: "product_slug", value: <slug> } })`. If found → skip; if not → create with metafield set. | Cleanest in 2026-01. Tags are searchable but not unique. Handles drift if titles change. Metafield is queryable, owned by us, immutable post-create. |
| 8 | **Push semantics:** **Create-only with skip-if-exists in MS1.** Re-running `push` after a Shopify edit NEVER overwrites edits. Update support deferred to MS1b. | Safer default; matches PRD "duplicate detection before Shopify create". Update opens conflict-resolution questions (which side wins per field) better answered after MS1 produces real data. |
| 9 | **Image upload — single path:** Staged upload from local file. `stagedUploadsCreate` → HTTP POST bytes to the signed URL → attach via `productCreate.media[].originalSource = <stagedTargetUrl>`. The wrapper takes a local file path; callers never construct stage URLs themselves. | Adi provides all Shopify-bound product images in the input directory; that's the only source of truth. No remote-URL pass-through needed — Lovable design-language imagery (web-search-discovered) is a separate concern that flows into `lovable_prompt.md`, not into Shopify. |
| 10 | **Collection strategy:** One collection per artist. Handle = `<artist_slug>`. Title = artist display name (from `artistCollection.title` in payload). Body HTML = `artistCollection.bodyHtml` (already in `ShopifyPayloadsSchema` from Decision 1.2). On push: `collectionByHandle` lookup → if exists, leave body unchanged (skip-if-exists rule); if not, `collectionCreate` followed by `publishablePublish` to **Online Store** sales channel. | One artist = one collection per the curatorial model in the PRD. Auto-publishing the collection but keeping products as drafts means: the collection is discoverable in admin & ready to receive products, but products themselves require human review before going live. |
| 11 | **Shopify collection image (MS1):** Optional, local file only. If Adi drops a `collection_image.{jpg,png}` in the artist's input directory, it is staged-uploaded and attached to the Shopify collection. If absent, the Shopify collection has no image (default placeholder). This is **only the Shopify admin's view of the collection**; it does NOT affect the Lovable-built customer-facing site. | The Lovable site's artist-page design language is a separate output stream (`lovable_prompt.md` + reference imagery) handled in Decision 5. The Shopify collection image is purely an admin-side niceness — useful when browsing collections in Shopify admin, irrelevant to the public storefront which Lovable owns. |
| 12 | **Metafield namespace:** All metafields use namespace `adi_s` (configurable via `config.shopify.metafieldNamespace`, default `"adi_s"`). Specific keys are data-driven from agent payloads — only the namespace is constant in code. | Single namespace = clean ownership. Configurable so a future fork or team install could rename without code changes. |
| 13 | **Metafield definition registration:** First push for a store calls `metafieldDefinitionCreate` (idempotent on `(namespace, key)` — duplicate creates return existing definition without error per 2026-01 behavior) for every metafield key the system will write. Subsequent pushes assume definitions exist; missing definitions cause `push_log.json` to record a warning per affected product. | Without definitions, metafields are "orphan" data — invisible in admin, untyped, easy to drift. Definitions also enforce types — defense in depth alongside our local Zod validation. |
| 14 | **Rate-limit handling:** Use SDK's built-in 429 retry + exponential backoff. Wrap each operation in a `withCostBudget` helper that reads response `extensions.cost.requestedQueryCost` and `throttleStatus.currentlyAvailable` and pauses if available < 30. Single shared budget across the push session. | Defensive but right-sized. At our volume (5–15 products × ~30 calls/run × 1 run/day) we will never approach Standard plan's 100 pts/sec. The cost-aware pause is a 5-line safety net. |
| 15 | **Failure recovery:** `push_log.json` is appended-to atomically per product result (`{ productSlug, status: 'created'|'skipped'|'failed', error?, shopifyProductId?, completedAt }`). Re-running `push` against the same run dir reads the log first and short-circuits already-completed entries (status `created` or `skipped`) without re-querying Shopify. | Crash-resilient, mirrors Decision 1.3's append-only run-dir pattern. Retry is cheap. |
| 16 | **Push order of operations:** (1) Validate `shopify_payloads.json` exists & schema-validates → (2) Auth + custom-app session → (3) `ensureMetafieldDefinitions` (idempotent) → (4) `findOrCreateCollection` → (5) For each product: read `push_log.json` to skip if already done; else `findProductBySlug`; if exists, log skip; else stage images → `productCreate` (status DRAFT) with metafields + collection assigned in single mutation where supported, else split across `productCreate` + `collectionAddProducts` → append `push_log.json` entry → (6) Finalize log with summary → (7) Exit `0` (all OK or skipped) or `3` (any failure). | Mirrors `manifest.json` lifecycle. Each step is independently testable. |
| 17 | **Update support:** **NOT in MS1.** Deferred to MS1b. | Confirmed by Adi. Filesystem-as-contract; push is one-way for MS1. |
| 18 | **Multi-store support:** **NOT in MS1.** Single store hardcoded via `SHOPIFY_STORE_DOMAIN`. | Single user, single gallery. |
| 19 | **Webhook integration:** **NOT in MS1.** No webhook listeners. `push` is one-shot. | Personal CLI; no daemon process. |
| 20 | **Test strategy:** (a) `InMemoryShopifyClient` implementing the same interface, used by all unit tests of `push` and the wrapper. (b) Optional integration tests against a Shopify development store (CLI-provisioned), gated behind `SHOPIFY_INTEGRATION_TEST=1`. (c) No VCR-style record/replay for MS1. | Aligns with Decision 1.1's fake-OpenAI testing pattern. Integration tests are useful but not blocking for CI. |

#### Implementer Best Practices — Shopify Client

1. **The SDK is encapsulated.** Only `src/shopify/client.ts` imports from `@shopify/shopify-api`. Agents and `push` import from `./client` and depend on the `ShopifyClient` interface, not the concrete class.
2. **All mutations are GraphQL.** No `client.rest.*` calls anywhere. CI grep enforces this (forbidden token: `\.rest\.` in `src/shopify/`).
3. **Every mutation response checks `userErrors[]`.** GraphQL Shopify mutations return both transport errors and a `userErrors` array (validation failures, insufficient scopes, etc.). The wrapper throws `ShopifyError(operation, userErrors)` when `userErrors.length > 0`.
4. **Cost is logged per call.** Every wrapper method logs `extensions.cost.actualQueryCost` to `run_log.md` so total push cost is auditable. (Logging format finalized in Decision 4.)
5. **The session is created once per push invocation.** Don't recreate per product. Session is held in the wrapper instance.
6. **Image staging is two-step:** (a) `stagedUploadsCreate` returns a signed URL + parameters; (b) HTTP POST to that URL with the image bytes. The wrapper does both atomically — caller passes a local file path, gets back a `resourceUrl` ready for `productCreate.media[].originalSource`. There is no second image-handling code path in MS1.
7. **Pin the API version in code AND config.** `shopify.config.apiVersion = ApiVersion.January26` and the version literal is also written to `manifest.json` so a re-run of `push` against an old run dir uses the version that was current when the run was created. (Future-proofing for API-version migration.)
8. **`.env` loading is via Node `--env-file=.env`.** No `dotenv` dependency. Validate presence of all three secrets before doing anything else; redact tokens in any error logs.
9. **`adi_s` metafield namespace is a constant in `src/shopify/constants.ts`.** Don't pass it as a method argument; that invites drift.

#### Cross-Reference: Lovable Design-Language Reference Imagery

The "AI-discovered imagery via web search of artist name + Instagram links Adi provides" requirement is **not** a Shopify-integration concern. It lives in the **Lovable output stream**, which is a two-artifact deliverable owned by Decision 5 (render step):

- `lovable_prompt.md` — text instructions for Lovable describing the design language for the artist's section of the site.
- **Reference imagery** — one or more image files saved into the run directory alongside the prompt, referenced by the prompt.

**Inputs that feed the reference imagery:**

- Web-search results for the artist's name (portraits, studio shots, in-situ artwork) — gathered by a future Research Agent web-search capability.
- Instagram links Adi optionally provides in the per-artist input directory.

This reference imagery NEVER becomes a Shopify product or collection image. The Shopify image path (Decision 2, sub-decision #9) and the Lovable design-language imagery stream are fully independent. Decision 5 will lock the storage location, filename convention, and how the prompt references them. A Research Agent capability amendment will define the web-search tool used to source web imagery.

#### Image Upload — Single Path Walkthrough

For each product or the optional collection image:

1. **Caller passes local file path** (e.g. `inputs/elena-voss/products/2024-01.jpg` or `inputs/elena-voss/collection_image.jpg`) to wrapper method.
2. **Wrapper validates** the file exists, is readable, and matches a supported MIME type (JPEG, PNG, WebP).
3. **`stagedUploadsCreate`** mutation returns a signed S3-compatible URL + form parameters.
4. **HTTP POST** the file bytes to the signed URL.
5. **`productCreate`** (or `collectionUpdate` for collection image) is called with `media[].originalSource = <stagedTargetUrl>` returned in step 3.
6. **Failure modes:** missing/unreadable file → wrapper throws before any network call (caller logs `failed`, push continues to next product). 4xx from signed URL upload → wrapper throws `ImageStageUploadError` (caller logs `failed`, push continues). Wrong MIME type → caller logs `failed`. Empty file (0 bytes) → caller logs `failed`.

#### Failure Semantics

| Failure | What halts | What's on disk | `push_log.json` status | Exit code |
|---|---|---|---|---|
| `.env` missing/empty values | Push halts before any Shopify call | Run dir untouched (no push_log written) | n/a | `3` |
| `shopify_payloads.json` schema-validates fail | Push halts on read | Previous run dir intact | n/a | `1` |
| Auth fails (invalid token / expired session) | Push halts on first call | `push_log.json` with status `failed` and error `auth_failed` | `failed` (entry for the run, no per-product entries) | `3` |
| `metafieldDefinitionCreate` fails for one key | Push halts (definition is a prerequisite) | `push_log.json` with `failed` and the offending key | `failed` | `3` |
| `collectionCreate` fails | Push halts | `push_log.json` with `failed` | `failed` | `3` |
| `productCreate` fails for product N | That product is logged `failed`; **push continues** to product N+1 (so partial progress is committed) | `push_log.json` with mixed `created`/`failed` entries | per-product | `3` if any failed |
| Image stage upload fails (missing file, unreadable, 4xx on signed URL upload, wrong MIME type) | That product is logged `failed`; push continues to the next product | per-product | `failed` | `3` |
| HTTP 429 (rate-limited) | SDK retry kicks in (built-in exponential backoff). After max retries, single product fails. | per-product (likely `failed`) | per-product | `3` if any failed |
| Network timeout | SDK retry; same as 429 | per-product | per-product | `3` if any failed |
| Ctrl+C mid-push | Push halts where it was. Some products may be created in Shopify but their `push_log.json` entry never written. | Whatever completed is in Shopify; `push_log.json` is the partial truth on disk | last completed entry intact; in-flight entry missing | none (process killed) |

**Recovery semantics:** Re-running `push` against the same run dir with `push_log.json` present:
- Entries with `status: created` or `status: skipped` → short-circuit (do not re-query Shopify).
- Entries with `status: failed` → re-attempt (full lookup + create flow).
- Products NOT in the log → attempt for the first time.
- This means a Ctrl+C followed by re-run will re-query Shopify for any product whose log entry is missing, find it via `productByIdentifier` if it was actually created, and write a `skipped` entry. **No duplicates ever.**

#### Implications Locked by This Decision

- **Push is genuinely idempotent.** `productByIdentifier` + `push_log.json` together close the gap. A user can re-run `push` after any kind of failure or interruption and the system converges to the same final Shopify state.
- **The `ShopifyClient` interface is the only Shopify dependency surface.** Tests use `InMemoryShopifyClient`; the rest of the codebase doesn't know GraphQL exists.
- **Drafts-only is structurally enforced.** The wrapper's `createProductDraft` method passes `status: DRAFT` constant; there is no path that creates a published product. Future "publish on push" support would require a new method and a deliberate caller change.
- **API version drift is impossible without a deliberate config change.** Pin in code, in config, AND in manifest. A future Shopify breaking change in `2026-04` doesn't silently break old runs.
- **Image-handling surface is small and uniform.** Single staged-upload code path, one place to debug, one MIME-type policy. Lovable design-language imagery is a separate output stream owned by Decision 5 — Decision 2 stays focused on "Shopify product/collection bytes from local files."
- **Cost auditing is built in.** Every push session logs total `actualQueryCost` to `run_log.md` and to `manifest.json` (extending `agentExecutions` shape with `pushExecution`). At Standard plan rates this is informational, not a budget control.
- **Metafield definitions create a soft schema in Shopify itself.** Once registered, the admin UI shows typed fields; clients querying the data get type guarantees. This makes manual review post-push easier for Adi.

#### Open Items Still Deferred

- Brand rules file format and prompt template engine — Decision 3
- Logging library and `run_log.md` line format (including the per-call cost log entries referenced above) — Decision 4
- Error taxonomy → CLI exit code mapping (the `3` vs. `1` choices in the failure-semantics table align with PRD but full taxonomy is Decision 4) — Decision 4
- Render step for `preview.html` and `lovable_prompt.md` (including AI-discovered design-language reference imagery for Lovable) — Decision 5
- Research Agent web-search tool capability (needed for AI-discovered imagery + any other inferential web-grounded research) — Decision 5 / amendment to Decision 1.1
- Update-on-push semantics — MS1b
- Multi-store support — post-MS1
- Webhook listeners — post-MS1

#### Author Confirmations & Pending Reviews

These are non-code commitments captured during Decision 2 that bind implementation but require human action before or during Story 1.

**Confirmed by Adi (locked):**

- Idempotency via `adi_s.product_slug` metafield + `productByIdentifier` lookup.
- Create-only push semantics in MS1; no update-on-push.
- **Single image upload path** for Shopify: local file → staged upload. Adi provides all product images. Optional `collection_image.{jpg,png}` in input dir for the Shopify collection's admin-side image.
- Collection auto-publishes to Online Store; products stay drafts.
- **AI-discovered design-language imagery for the Lovable site is a Decision 5 concern, not Decision 2.** Reference imagery (artist portraits, Instagram, web search) flows into `lovable_prompt.md`, never into Shopify.
- **Lovable output is a two-artifact deliverable:** `lovable_prompt.md` + reference image(s). Reference imagery is sourced from web search of the artist's name and Instagram links Adi provides in the input directory. This stream is fully separate from the Shopify image path. Storage layout, filename convention, and prompt-to-image referencing are owned by Decision 5.

**Pending — must complete before MS1 Story 1 (implementation start):**

- **Shopify custom app registration via Dev Dashboard.** Adi must register the custom app at `partners.shopify.com` Dev Dashboard (the legacy admin "Develop apps" path is closed since Jan 1, 2026), install on his store, and copy `Admin API Access Token` + `API Secret Key` into a local `.env` file. Verify scopes include `write_products` + `read_products`. Owner: Adi. Documented in `docs/developer-guide.md`.
- **Test store access.** A development store provisioned via Shopify CLI (`shopify app dev`) for integration tests. Optional but recommended; lets MS1 development happen without touching the production gallery store. Owner: Adi.
- **Decide on existing-products policy.** If Adi's production store already has products from prior manual entry, the metafield-based `productByIdentifier` lookup will not find them (they lack the `adi_s.product_slug` metafield). They will be re-created by `push` as new products. **Adi must confirm:** for the first MS1 push, is the target store empty of artist products, OR will Adi manually backfill `adi_s.product_slug` metafields on existing products to prevent duplicates? Owner: Adi, before first push.

### Decision 3: Configuration Files (Brand Rules + Prompt Templates)

**Decision:** Two related concerns settled together because both involve "data files consumed by agents at runtime, not hardcoded in source":

1. **Brand rules** — single YAML file at `config/brand-rules.yaml`, Zod-validated on load, passed as a `BrandRules` object into Content Agent, QA Agent, and the Render step's `lovable_prompt.md` site-level header.
2. **Prompt templates** — Adidown files at `prompts/<agent_name>.md` (already established by Decision 1.1's worked example), interpolated by a bespoke ~30-LOC `{{var}}` substitution utility at `src/prompts/render.ts`. **No template library.** Variables are a flat string map derived from the agent's `inputSchema` instance — caller pre-formats arrays/objects into strings before handing off.

This was chosen over (a) **TOML for brand rules** (rejected: awkward multi-line strings for tone-phrase samples); (b) **JSON for brand rules** (rejected: no comments, painful to hand-edit, verbose for nested voice rules); (c) **TypeScript module for brand rules** (rejected: violates PRD line 408 — "configurable without code changes"); (d) **Mustache.js / Handlebars for prompts** (rejected: iteration/conditional features unused because schema-driven structured outputs let the model iterate internally per the output schema's array shapes; one extra dep with no payoff); (e) **ETA for prompts** (rejected: discontinued per May 2026 maintainer status).

#### Locked Sub-Decisions

| # | Decision | Rationale |
|---|---|---|
| 1 | **Brand rules format: YAML** via `yaml@2.8.4` (no transitive deps, ISC license, multi-line string support, comments allowed) | Human-friendly for Adi to hand-edit voice principles, forbidden language, sample phrases. YAML 1.2 + comments + heredoc-style strings are the right shape for the data. |
| 2 | **Brand rules location: `config/brand-rules.yaml`** (single file, top-level `config/` dir) | Separates "data the user edits" from `src/` (code) and `prompts/` (agent instructions). Single file keeps the schema cohesive in MS1; split per-concern only if it grows unwieldy in MS1b. |
| 3 | **Brand rules Zod schema:** `BrandRulesSchema` in `src/schemas/brand-rules.ts`. Top-level fields (MS1): `version: z.literal('1')`, `voice: { principles: string[], samplePhrases: string[], forbiddenPatterns: string[] }`, `claims: { forbiddenClaims: string[], requiredDisclosures: { pricedProduct?: string, contactForPrice?: string, collectionPage?: string } }`, `preview: { palette?: { background?, text?, accent? }, typography?: { bodyFamily?, uiFamily? } }` (overrides Decision 5 #9 defaults; all `nullableOptional`). | Typed contract that QA can grep against and Content/Render can read. `version` field future-proofs schema migration. Preview overrides hook into the existing `preview.html` style block without re-architecting Decision 5. |
| 4 | **Loading lifecycle:** `loadBrandRules()` runs once at CLI startup, before any agent execution. Reads `config/brand-rules.yaml`, parses YAML, validates against `BrandRulesSchema`, throws `ConfigError('brand-rules', issues[])` on failure → CLI exits with code `1` (validation failure). No hot reload. | Fail-fast = bug surfaces immediately. Single user, single CLI run = no need for file watchers. Adi edits → restart. |
| 5 | **Where `BrandRules` flows:** `runAgent` is amended to accept an optional `brandRules?: BrandRules` field on the descriptor; when present, it's added to the prompt template's variable scope as `{{brand}}` (a JSON-stringified subset, NOT the full object — see #6). Content Agent and QA Agent descriptors set this; Research and Executor leave it unset. Render step's orchestrator passes `BrandRules` directly into the pure render function (per Decision 5 #1). | Brand rules are NOT relevant to Research (facts only) or Executor (mechanical payload assembly). Passing them only where they matter prevents unintended prompt-content drift. |
| 6 | **`{{brand}}` interpolation contract:** Whatever subset the prompt needs is pre-stringified in the agent's input-mapper layer — the prompt template never sees a JS object. Example for Content Agent: `{ brand: { voicePrinciples: rules.voice.principles.join('\n- '), samplePhrases: rules.voice.samplePhrases.join('\n- '), forbiddenPatterns: rules.voice.forbiddenPatterns.join(', ') } }`. | Keeps the prompt-render utility dumb (no nested-key resolution, no JSON formatting). All formatting decisions live in TS where they're typed and testable. |
| 7 | **Prompt template engine: bespoke `{{var}}` regex substitution.** Implementation: `renderPrompt(template: string, vars: Record<string, string>): string` — replaces every `{{key}}` (whitespace-tolerant: `{{ key }}`) with `vars[key]`. Throws `PromptRenderError(templatePath, missingKey)` if a `{{key}}` has no matching var. ~30 LOC. | Aligns with Decision 5 #2 ("no template library") precedent. No iteration/conditional features needed because the OpenAI structured-output schema does the iteration enforcement. Lower deps + lower drift risk + transparent failure mode. |
| 8 | **Strict missing-variable check is mandatory.** Silently leaving `{{x}}` in the rendered prompt would ship the literal string `{{x}}` to the model — the model would either refuse or generate garbage. Throw before the API call. | Surfaces template/code drift loudly during dev; impossible to ship stale templates after schema changes. |
| 9 | **Unused-variable check is NOT mandatory.** Passing more vars than the template uses is fine (prompts may evolve to use fewer fields without breaking the input shape). | Prompts evolve more frequently than schemas. Strictness here would create churn without value. |
| 10 | **Template variable contract:** Variables are a flat `Record<string, string>`. No nested keys (`{{user.name}}` is NOT supported). Caller maps from typed `inputSchema` → flat string map in a thin per-agent input-mapper function (e.g., `src/agents/research.ts` exports `mapInputToPromptVars`). | Keeps the renderer trivial. Per-agent mapper is typed, mockable, and the natural place to format arrays into bullet lists. |
| 11 | **Template loading & caching:** Already locked by Decision 1.1 #11 — module-level `Map<path, string>`, read-on-first-use, no cache invalidation in MS1. This sub-decision just notes that the bespoke renderer respects that contract. | Single-user CLI, sequential pipeline. No cache invalidation needed. |
| 12 | **File path conventions:** Brand rules → `config/brand-rules.yaml`. Prompt templates → `prompts/<agent_name>.md` (e.g., `prompts/research.md`). Both paths resolved relative to project root, configurable via env vars `ADI_S_CONFIG_DIR` and `ADI_S_PROMPTS_DIR` for testing (defaults assumed in production). | Standard project-root anchoring. Env var override = clean test fixtures via tmp dirs. |
| 13 | **What's NOT in `brand-rules.yaml` (MS1):** model selection (Decision 1.4), Shopify field mappings (Decision 2 — handled by metafield definitions registered with Shopify), exit code mapping (Decision 4), per-agent prompt fragments (those live in `prompts/`). | Brand rules = "what the brand sounds like and what it doesn't say." Other config concerns get their own files or stay in code. |

#### `BrandRulesSchema` — Initial Shape (MS1)

```typescript
import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';

export const BrandRulesSchema = z.object({
  version: z.literal('1'),
  voice: z.object({
    principles: z.array(z.string()).describe('Voice principles, e.g. "Confident but never boastful"'),
    samplePhrases: z.array(z.string()).describe('Tone exemplars; QA Agent uses these as positive reference'),
    forbiddenPatterns: z.array(z.string()).describe('Words/phrases QA blocks; e.g. "stunning", "must-have", "exclusive"'),
  }),
  claims: z.object({
    forbiddenClaims: z.array(z.string()).describe('Substantive claims that may not appear without evidence; e.g. "museum-collected", "limited edition"'),
    requiredDisclosures: z.object({
      pricedProduct: nullableOptional(z.string()).describe('Disclosure appended to priced products; e.g. "Ships within 7 business days"'),
      contactForPrice: nullableOptional(z.string()).describe('CTA copy / disclosure for contact-for-price products'),
      collectionPage: nullableOptional(z.string()).describe('Footer disclosure for the collection page'),
    }),
  }),
  preview: nullableOptional(z.object({
    palette: nullableOptional(z.object({
      background: nullableOptional(z.string().regex(/^#[0-9a-fA-F]{6}$/)),
      text: nullableOptional(z.string().regex(/^#[0-9a-fA-F]{6}$/)),
      accent: nullableOptional(z.string().regex(/^#[0-9a-fA-F]{6}$/)),
    })),
    typography: nullableOptional(z.object({
      bodyFamily: nullableOptional(z.string()),
      uiFamily: nullableOptional(z.string()),
    })),
  })).describe('Optional overrides for preview.html styling; falls back to Decision 5 #9 defaults'),
});

export type BrandRules = z.infer<typeof BrandRulesSchema>;
```

#### Initial `config/brand-rules.yaml` (Sample, Shipped with Repo)

```yaml
version: '1'

voice:
  principles:
    - Confident but never boastful
    - Concrete over abstract — describe what's there, not what to feel
    - One idea per sentence; let pauses do the work
    - The collector is sophisticated; do not explain art to them
  samplePhrases:
    - "Cast bronze, lost-wax method, edition of seven."
    - "Voss works in the long tradition of figurative bronze, sharpened by a contemporary hand."
    - "From the artist's Berlin studio."
  forbiddenPatterns:
    - stunning
    - must-have
    - one-of-a-kind
    - exclusive
    - breathtaking
    - timeless
    - exquisite

claims:
  forbiddenClaims:
    - museum-collected
    - critically acclaimed
    - investment-grade
    - limited edition          # unless explicitly provided as input
  requiredDisclosures:
    pricedProduct: "Ships within 10 business days from the artist's studio."
    contactForPrice: "Available by inquiry. Contact the gallery for pricing and provenance."
    collectionPage: null
```

This sample is a starting point committed to the repo; Adi refines voice/claims content during Story 3 (Content Agent) or Story 4 (QA Agent) integration.

#### `renderPrompt` — Implementation Sketch

```typescript
export class PromptRenderError extends Error {
  constructor(public templatePath: string, public missingKey: string) {
    super(`Prompt template ${templatePath} references {{${missingKey}}} but no value was provided.`);
    this.name = 'PromptRenderError';
  }
}

const VAR_PATTERN = /\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g;

export function renderPrompt(
  template: string,
  vars: Record<string, string>,
  templatePath: string,
): string {
  return template.replace(VAR_PATTERN, (_, key) => {
    if (!(key in vars)) throw new PromptRenderError(templatePath, key);
    return vars[key];
  });
}
```

#### Failure Semantics

| Failure | What halts | What's on disk | Exit code |
|---|---|---|---|
| `config/brand-rules.yaml` missing | CLI halts at startup, before any agent runs | Run dir not created | `1` (validation) |
| YAML parse error | CLI halts at startup | Run dir not created | `1` |
| Brand rules schema validation fails (Zod issue) | CLI halts at startup, error prints all Zod issues | Run dir not created | `1` |
| Prompt template file missing on first read | Fails on first agent run; per-agent error wrapped as `AgentError(name, 'config_missing', cause)` | Manifest entry written `failed`; pipeline halts | `1` |
| `PromptRenderError` (missing variable) | Fails before the OpenAI call (zero token cost) | Manifest entry written `failed`; pipeline halts | `1` |
| Unused variables in `vars` map | Silent success — by design (sub-decision #9) | n/a | n/a |

#### Implications Locked by This Decision

- **Adi can re-tune voice without a rebuild.** Edit `config/brand-rules.yaml`, run `adi_s run` again. The QA Agent re-evaluates against new forbidden patterns; the Content Agent re-anchors to new sample phrases. No code changes, no PR.
- **QA Agent has a typed, testable contract for "what passes."** `forbiddenPatterns` and `forbiddenClaims` become grep-targets in QA's prompt + code. Tests assert against fixtures.
- **Prompts stay simple.** Pure variable interpolation pushes structural complexity into the schema (where it's typed) and the per-agent input-mapper (where it's testable). No prompt-engine version drift.
- **`{{brand}}` in prompts is a single, agreed-upon convention.** Content/QA prompt templates can reference brand voice without each prompt re-templating from scratch.
- **Preview override hooks into Decision 5 cleanly.** When `preview.palette` is set in YAML, Render reads it; when not, Decision 5 #9 defaults apply. Zero impact on already-locked Decision 5.
- **Test fixtures are trivial.** Tmp dir + `ADI_S_CONFIG_DIR=/tmp/test-config` + a fixture YAML = isolated test. No mocking the filesystem.

#### Open Items Still Deferred

- **Logging library + `run_log.md` line format** — Decision 4 (next).
- **Error taxonomy → CLI exit code mapping** (the `1` choices in failure-semantics align with PRD but the full taxonomy is Decision 4) — Decision 4.
- **Per-product brand voice variants** (e.g., portrait vs. sculpture sub-voices) — MS1b.
- **Multi-locale brand rules** (`brand-rules.en.yaml`, `brand-rules.de.yaml`) — post-MS1.
- **Hot-reload during `adi_s run`** — never (intentional simplicity).

#### Author Confirmations & Pending Reviews

**Confirmed by Adi (locked):**

- Brand rules in YAML at `config/brand-rules.yaml`, single file, version-tagged.
- Prompt templates as Adidown at `prompts/<agent_name>.md`, bespoke `{{var}}` interpolation, no template library.
- `BrandRules` flows to Content + QA + Render only; Research and Executor never see it.
- Initial schema covers voice, claims/disclosures, optional preview overrides — extensible later without breaking changes (add fields as `nullableOptional`).

**Pending — must complete before MS1 Story 1 (implementation start):**

- **Adi drafts the initial `config/brand-rules.yaml` content.** The sample in this decision is a starting point, not a finalized artifact. Adi should iterate on `voice.principles`, `voice.samplePhrases`, `voice.forbiddenPatterns`, and `claims.forbiddenClaims` based on actual Guzmmelier brand voice. **Owner:** Adi, before Story 3 (Content Agent) or Story 4 (QA Agent) — whichever comes first.
- **Sample-phrase calibration.** After first end-to-end run, Adi should review what the Content Agent produces against the sample phrases and either (a) accept the output as on-voice, or (b) refine the samples to better steer future runs. **Owner:** Adi, during first MS1 dry run.

### Decision 5: Render Step (`preview.html`, `lovable_prompt.md`, Design-Language Reference Imagery)

**Decision:** A pure-function render step turns `shopify_payloads.json` (and `research_report.json` for design-language imagery) into three artifacts in the run directory: `preview.html` (self-contained, base64-embedded images, browser-viewable), `lovable_prompt.md` (Adidown handoff for the Lovable site builder), and `lovable_references/` (a folder of locally-saved design-language reference images that the Lovable prompt links to). The render step runs automatically at end of `adi_s run`, AND is invokable standalone via `adi_s render <run_dir>` for visual-direction overrides (FR32) — overrides land in append-only sibling `renders/<render_id>/` subdirs so the original render is preserved. Design-language reference imagery is discovered by the Research Agent via OpenAI's `web_search` tool (which is combinable with structured output in a single API call); the render step picks top 3 candidates with type-diversity (portrait + studio + work-in-situ when available) and downloads them locally. **No AI calls happen in the render step itself.** Render failure to obtain reference imagery never blocks output — text-only Lovable prompt is always produced.

This was chosen over (a) using a templating library like Handlebars/EJS (rejected: native ES tagged template literals are sufficient for two templates and avoid library version drift), (b) embedding remote URL references only without local downloads (rejected: makes the run dir non-portable and breaks when sources go down), (c) running the render inside the Executor agent as a `postProcess` hook (rejected per Decision 1.1 sub-decision #9 — keeps the runner generic), and (d) making the visual-direction override an in-place overwrite (rejected: violates the append-only run-dir contract from Decision 1.3).

#### Locked Sub-Decisions

| # | Decision | Rationale |
|---|---|---|
| 1 | **Render is a pure function.** Signature: `render({ shopifyPayloads, factSources, designLanguageImagery, brandRules }) → { previewHtml: string, lovablePromptMd: string, referenceImageBytes: Array<{ filename, bytes }> }`. No AI, no Shopify, no network for the function itself (image fetch happens in a separate orchestrator that calls the function). | Trivially testable. Idempotent. Re-runnable. |
| 2 | **Template engine: native ES tagged template literals.** No library. One file `src/render/templates.ts` exports `previewHtml(...)` and `lovablePromptMd(...)`. | Two templates total in MS1; library is dead weight. Stays close to TypeScript types. Aligns with simplicity preference. |
| 3 | **Output artifacts:** `preview.html` (self-contained — inline CSS, base64-embedded product images), `lovable_prompt.md` (Adidown), `lovable_references/<ordinal>_<type>.<ext>` (locally-saved design-language reference images). All written via `PersistenceClient.writeText` per Decision 1.3 (text + binary write helpers). | Self-contained `preview.html` is shareable and screenshotable. `lovable_references/` makes the run dir hand-overable. |
| 4 | **Design-language imagery — discovery (Research Agent amendment via Decision 1.1):** Research Agent's descriptor sets `tools: [{ type: 'web_search' }]`. Research's prompt instructs it to search for `<artist name>`, `<artist name> studio`, `<artist name> Instagram`, `<artist name> exhibition`, plus any explicit social/web URLs from artist input. | Combined web_search + structured output in one Responses API call (verified May 2026). Runner amendment is ~3 lines. Other agents leave `tools` unset and behave identically to today. |
| 5 | **Schema amendment to Decision 1.2:** `ResearchReportSchema.factSources.inferredAnalysis` gains a required field: `designLanguageImagery: Array<{ url, sourceDescription, citation, rationale, type, confidence }>` where `type` is `'portrait' \| 'studio' \| 'work_in_situ' \| 'editorial' \| 'other'` and `confidence` is `number().min(0).max(1)`. Empty array allowed (zero candidates is a valid result). | Typed, citable, ranked. QA can validate well-formed URLs and sane confidence values. Renderer's selection logic is mechanical against this shape. |
| 6 | **Selection logic in Render step:** Pick **top 3** candidates. First pass: prefer one each of `portrait`, `studio`, `work_in_situ` if present in candidates (highest-confidence per type). Second pass: fill remaining slots with highest-confidence remaining (any type). Logged: which were picked, which were skipped, why (size below threshold, fetch failed, etc.). | Diversity over quantity. 3 reference images is enough for Lovable to absorb mood without overloading the prompt. Hardcoded for MS1; configurable via brand rules (Decision 3) in MS1b. |
| 7 | **Image fetch & local save:** For each selected candidate: Node native `fetch` → validate `Content-Type` is `image/jpeg`, `image/png`, or `image/webp` → validate fetched bytes meet size threshold (≥800px on long edge — checked via lightweight `image-size` package OR by reading PNG/JPEG headers manually) → atomic write to `lovable_references/<ordinal>_<type>.<ext>` with sanitized filename. On 4xx, timeout, format/size failure: skip; pick next-ranked candidate; log the skip. | Self-contained run dir. Resilient to common failure sources (Instagram scraping blocks, gallery hotlink protection). |
| 8 | **`lovable_prompt.md` structure** (Adidown sections in order): (a) Site-level header — gallery context, brand voice excerpt from `brandRules`, top-of-prompt instructions to Lovable. (b) Artist section — collection title, body, "Design Language Reference" subsection embedding `![<sourceDescription>](lovable_references/<file>)` for each picked image, with citation URLs as footnotes (`[^1]: <originalUrl>`). (c) Visual direction notes from `factSources.inferredAnalysis.pageMoodRecommendation`. (d) Per-product cards — title, hero image (relative path to product image we already provided to Shopify), description, CTA per purchase mode (`Add to Cart` / `Inquire About This Piece`). | Adidown is Lovable's native input. Embedded local references + URL citations gives Lovable both the bytes (immediate use) and provenance (visual lineage). Per-product cards make the storefront layout intent explicit. |
| 9 | **`preview.html` styling:** Minimal premium-gallery aesthetic. Serif body typography (`Cormorant Garamond` or system serif fallback), sans-serif UI accents, generous whitespace (≥48px gutters), monochrome palette with one accent color (default `#1a1a1a` text on `#fafaf7` background, `#806040` accent). Inline CSS, no external framework, no JS. Self-contained file under ~50KB plus embedded images. Renders as a vertical scroll: gallery header → artist collection block → product cards (3-column grid above 900px, single-column below). | Premium feel matters for self-review and screenshot-sharing. Inline CSS = portable. No framework = no version drift. |
| 10 | **Visual direction override (FR32):** New CLI command: `adi_s render <run_dir> [--design-mood <text-override>] [--imagery-source <local-dir>]`. Re-runs ONLY the Render step against an existing run dir's `shopify_payloads.json` + `research_report.json`. Output goes to a sibling subdir: `outputs/<artist>/<run>/renders/<render_YYYYMMDD_HHMMSS_xxxx>/`. The original `preview.html` / `lovable_prompt.md` / `lovable_references/` at the run-dir root remain untouched. | FR32 satisfied without re-running any agent. Append-only sub-rendering is auditable; original render is preserved as the primary. |
| 11 | **Override flag semantics:** `--design-mood "<text>"` overrides `factSources.inferredAnalysis.pageMoodRecommendation` for this render only (does not modify `research_report.json` on disk). `--imagery-source <local-dir>` overrides design-language imagery: instead of using `designLanguageImagery` candidates from the report, the render scans the local dir for image files and picks the first 3 (or all, if fewer than 3). | Lets Adi either nudge the AI's mood call OR fully take over imagery without re-running Research. |
| 12 | **`render` failure modes:** (a) Zero usable design-language candidates after fetch attempts → render proceeds, `lovable_prompt.md` has text-only design notes; warning logged. (b) Template render throws → fails with `validation_failed` exit code `1`. (c) Disk full mid-write → atomic-write rule from Decision 1.3 protects existing files. (d) Run dir missing or corrupted when invoked standalone → exit `1` with clear error. | Render is best-effort enrichment for imagery; never blocks on imagery. Text output is always produced. |
| 13 | **Web search budget:** Web search via OpenAI Responses API adds tokens (~$0.025–$0.05 per search call, May 2026 pricing) plus the artist research query tokens. At ~5 search calls per Research Agent run, ~$0.25 added per artist. Recorded in `manifest.json` (extending `agentExecutions[].tokensUsed` with optional `webSearchCalls: number`). No budget cap in MS1. | Informational at our volume. No budget gate needed; data lets you decide a cap later if it ever matters. |
| 14 | **Render runs both inline and standalone:** Inline at end of `adi_s run` (after Executor agent completes successfully); standalone via `adi_s render <run_dir>`. Both code paths invoke the same pure function. | Convenience. No special-casing in runner. |
| 15 | **NOT in MS1:** AI-driven imagery selection (we use mechanical type-diversity + confidence ranking), brand-rules-driven palette in `preview.html`, multi-language Lovable prompts, per-product design-language imagery (only collection-level). | Bounded scope; future MS1b candidates. |

#### Decision 1.1 Amendment — Optional `tools` on Agent Descriptors

Decision 1.1 was specified with no agent tooling. Decision 5 requires the Research Agent to use OpenAI's `web_search` tool. The amendment is small:

**New sub-decision (1.1 #12):** Agent descriptor MAY include an optional `tools?: ResponsesAPITool[]` field (typed as the OpenAI SDK's tool union). When set, `runAgent` passes the tools array through to `client.responses.parse({ ..., tools })`. When unset (default), agent runs as pure structured-output (current 1.1 behavior). Research Agent's descriptor sets `tools: [{ type: 'web_search' }]`. Content, QA, and Executor agents explicitly leave `tools` unset.

**Implementer note:** The runner does NOT need to handle multi-turn tool loops. With the OpenAI Responses API, `web_search` is a built-in tool that the model invokes internally; the API returns the final structured output in `rsp.output_parsed` after any web_search calls are completed. The runner's existing flow is unchanged; only the request payload gains a `tools` field.

#### Decision 1.2 Amendment — `designLanguageImagery` on `ResearchReportSchema`

Add to `factSources.inferredAnalysis`:

```typescript
designLanguageImagery: z.array(
  z.object({
    url: z.string().url(),
    sourceDescription: z.string().describe('Brief human description, e.g. "Artist portrait at studio, 2024"'),
    citation: z.string().describe('Source attribution, e.g. "Instagram @elenavoss" or "elenavoss.com/about"'),
    rationale: z.string().describe('Why this image is relevant to the design language'),
    type: z.enum(['portrait', 'studio', 'work_in_situ', 'editorial', 'other']),
    confidence: z.number().min(0).max(1).describe('Research Agent\'s confidence this image fits the artist\'s design language'),
  })
).describe('Web-search-discovered candidate images for Lovable design-language reference. Empty array if zero usable candidates.'),
```

This is a Decision 1.2 schema addition. The pre-existing `ContentPackageSchema` and downstream payload schemas are unaffected — design-language imagery does NOT flow to the Content Agent or the Executor. It flows from Research → Render only.

#### Implementer Best Practices — Render Step

1. **The render function is a pure function.** It takes data in, returns artifacts out. No fs, no fetch, no network. The orchestrator (the function that calls it from the run pipeline) handles fetching reference imagery, base64-encoding product images, and writing artifacts to disk via `PersistenceClient`.
2. **Image base64 encoding for `preview.html` happens in the orchestrator**, not in the template. Template receives `data:image/jpeg;base64,...` strings ready for `<img src=...>`.
3. **Reference image fetching is sequential**, not parallel — at 3 candidates max, parallel adds complexity for no gain at our scale.
4. **Filename sanitization** for `lovable_references/<ordinal>_<type>.<ext>`: ordinal is 0-indexed pick order; type is from the schema enum; ext derives from `Content-Type` header (`.jpg` for JPEG, `.png` for PNG, `.webp` for WebP). Never trust the URL's path extension.
5. **MIME validation is on the response header AND the fetched bytes' magic numbers** — defense in depth (some hosts return wrong Content-Type on hotlink-protected redirects).
6. **The `--imagery-source <local-dir>` override scans the dir non-recursively** for `*.{jpg,jpeg,png,webp}`, sorts alphabetically, picks first 3. Source-dir filenames are preserved into `lovable_references/`.
7. **Both `preview.html` and `lovable_prompt.md` MUST be deterministic** given identical inputs. No timestamps embedded in content (timestamps are in the run dir name and `manifest.json`); no random IDs. Diffing two renders surfaces only real differences.
8. **Visual-direction-override renders MUST update `manifest.json`** with a `renders[]` array entry recording `{ renderId, createdAt, designMoodOverride?, imageryOverride? }`. This makes the audit trail complete.

#### Final Run Directory Layout (Updated)

Extending the layout from Decision 1.3:

```
outputs/
  <artist-slug>/
    run_<YYYYMMDD>_<HHMMSS>_<xxxx>/
      manifest.json
      research_report.json
      content_package.json
      qa_report.json
      shopify_payloads.json
      preview.html                                  # primary render
      lovable_prompt.md                             # primary render
      lovable_references/                           # primary render's downloaded reference images
        0_portrait.jpg
        1_studio.jpg
        2_work_in_situ.jpg
      run_log.md
      renders/                                      # only present if visual-direction overrides were run
        render_<YYYYMMDD>_<HHMMSS>_<xxxx>/
          preview.html
          lovable_prompt.md
          lovable_references/
            0_portrait.jpg
            1_studio.jpg
            2_work_in_situ.jpg
          render_meta.json                          # { designMoodOverride?, imageryOverride? }
```

#### Failure Semantics

| Failure | What halts | What's on disk | `manifest.json` status | Exit code |
|---|---|---|---|---|
| Zero design-language candidates from Research | Render proceeds with text-only | `lovable_prompt.md` w/o imagery, no `lovable_references/` (or empty dir) | `agentExecutions[].status: success`; render completes; warning logged | `0` |
| All candidate fetches fail (4xx, timeout, MIME mismatch) | Render proceeds with text-only | Same as above | `success`; warning logged | `0` |
| Some candidates succeed, some fail | Render proceeds with whatever succeeded | `lovable_references/` has 1 or 2 files instead of 3 | `success`; per-candidate failures logged | `0` |
| Template render throws | Render fails | Previous run-dir files intact (atomic write) | `failed`; render not produced | `1` |
| `adi_s render <run_dir>` against missing/corrupted run dir | Standalone render fails immediately | n/a | n/a (no manifest update) | `1` |
| Override `--imagery-source` dir empty / no images | Render proceeds with text-only | Same as zero-candidate case | `success` (override render); warning logged | `0` |

#### Implications Locked by This Decision

- **The run dir is the complete artifact for the Lovable handoff.** Adi can hand `outputs/elena-voss/run_<id>/` to Lovable as a single folder; everything Lovable needs is there.
- **FR32 (visual direction override) is satisfied with no AI re-runs.** A new `renders/<render_id>/` subdir is created in seconds; original render preserved. Adi can iterate on visual direction cheaply.
- **Reference imagery flow is auditable end-to-end.** Search query → candidates → confidence ranking → selection → download → embed in prompt → citation in markdown → file in `lovable_references/`. Every link is traceable.
- **Imagery discovery is a Research-Agent concern, not a Render-step concern.** Render is downstream — it consumes whatever Research produced. This means if you want to change the discovery strategy (different search queries, different image-type categories), you change Research's prompt template — render code stays put.
- **The Decision 1.1 amendment for `tools` is forward-compatible.** Future agents can opt into other tools (file_search, code_interpreter) by just setting the `tools` field. No further runner changes.
- **Render is testable without network access.** Pure function + injected reference image bytes = unit testable. Orchestrator (which fetches) is tested separately with a fake fetch.

#### Open Items Still Deferred

- Brand rules content (the data behind `brandRules.voicePrinciples`, etc., consumed by `lovable_prompt.md` site-level header) — Decision 3
- Prompt template engine for agent prompts (Research, Content, QA) — Decision 3
- Logging library and `run_log.md` line format (including the per-fetch and per-search log entries referenced above) — Decision 4
- Error taxonomy → CLI exit code mapping (the `1` choices in render failure-semantics align with PRD but full taxonomy is Decision 4) — Decision 4
- AI-driven imagery selection (replacing mechanical type-diversity + confidence ranking) — MS1b
- Brand-rules-driven `preview.html` palette — MS1b
- Per-product design-language imagery (currently collection-level only) — MS1b
- Multi-language Lovable prompts — post-MS1

#### Author Confirmations & Pending Reviews

**Confirmed by Adi (locked):**

- Render is a pure-function step that runs both inline (after Executor) and standalone (`adi_s render`).
- Three artifacts produced: `preview.html`, `lovable_prompt.md`, `lovable_references/`.
- Native template literals; no templating library.
- Self-contained `preview.html` (inline CSS, base64-embedded product images).
- Design-language imagery flows from Research Agent web search → render selection (top 3, type-diversified) → local download → embedded in Lovable prompt.
- Visual direction overrides go to append-only `renders/<render_id>/` subdirs.
- No web-search budget cap in MS1; cost recorded in manifest.

**Pending — must complete before MS1 Story 1 (implementation start):**

- **Verify OpenAI Responses API tool-call shape for our Node SDK version.** Decision 5 sub-decision #4 assumes `tools: [{ type: 'web_search' }]` works as a built-in tool with `client.responses.parse(...)` returning structured output in `rsp.output_parsed` after web_search internally completes. This is consistent with May 2026 documentation but should be smoke-tested against the SDK before the Research Agent prompt is built. Owner: implementer of Story 2 (Research Agent).
- **`preview.html` design pass.** The minimal premium-gallery aesthetic in sub-decision #9 is a directional spec, not a finalized design. Adi + UX Designer should review the first generated `preview.html` against a real artist's data and iterate on typography/spacing/color before MS1 closeout. Owner: Adi + UX Designer (Sally), during Story 5 or 6.
- **Lovable prompt structure validation.** The Adidown structure in sub-decision #8 is a starting point. Adi should hand the first generated `lovable_prompt.md` (with all 3 reference images) to an actual Lovable session and confirm Lovable produces a usable site from it. If not, the prompt structure needs revision (and possibly a new sub-decision). Owner: Adi, during Story 6 or 7.

### Decision 4: Logging + Error Taxonomy + Exit Codes

**Decision:** No external logging library. A thin `Logger` class in `src/logging/logger.ts` writes simultaneously to stdout (live progress) and to the active run dir's `run_log.md` (audit trail). Errors are classified by **source-typed exception classes** already established across Decisions 1.x / 2 / 3 / 5; the CLI's top-level catch maps each to one of four PRD-defined exit codes. QA-blocked is **not an exception** — it's the QA Agent's structured output `status: 'blocked'` and is mapped to exit code `2` at the orchestrator level.

This was chosen over (a) `pino` (rejected: JSON-first design fights against the human-readable Adidown audit trail Adi reads), (b) `winston` (rejected: mature but heavyweight for our 2-sink case), and (c) plain `console.log` everywhere (rejected: no centralized secret-redaction or `run_log.md` mirroring). The custom `Logger` is ~50 LOC and avoids one more dependency.

#### Locked Sub-Decisions

| # | Decision | Rationale |
|---|---|---|
| 1 | **No logging library.** Custom `Logger` class with `info/warn/error/debug` methods writes to BOTH stdout AND the active run dir's `run_log.md` (when a run dir is active). | Two sinks, both human-readable. JSON sinks (pino's strength) are not used by this single-user CLI. |
| 2 | **`run_log.md` line format:** Adidown bullet list, one line per event: `- HH:MM:SS [LEVEL] [stage] message (key=value, key=value)` where `stage ∈ {validate, research, content, qa, executor, render, push, cli}`. Optional structured key-value pairs after the message for searchable context (model name, file path, candidate URL, etc.). | Human-scannable; greppable by stage; renders cleanly in Adidown viewers. Aligns with the rest of the run dir's Adidown-friendly artifacts. |
| 3 | **Stdout format:** Same content as `run_log.md` line, prefixed with current `stage` for live progress. Color hints via ANSI when `process.stdout.isTTY` (else plain). | TTY users get readable progress; CI/non-TTY users get clean text. |
| 4 | **Secret redaction:** `Logger` accepts a `redactionList: string[]` at construction (populated from loaded `.env` values: `SHOPIFY_ADMIN_API_TOKEN`, `OPENAI_API_KEY`, `SHOPIFY_API_SECRET`). Every message is scanned for those substrings and replaced with `[REDACTED]` before writing to either sink. Threshold: only values ≥8 characters are redacted (avoids false positives on short test values). | Defense-in-depth: an accidentally-logged token never reaches `run_log.md` (committable artifact) or stdout (screenshot-able). |
| 5 | **Run-dir activation:** `Logger.attachRunDir(path)` switches the file sink to that dir's `run_log.md`. Called by the runner immediately after `outputs/<artist>/<run_id>/` is created (per Decision 1.3). Logs written before activation go to stdout only. | Pre-run-dir logs (CLI parsing, config loading) have nowhere to persist; that's fine — they appear on stdout and are typically Adi's terminal scrollback. |
| 6 | **No log levels filtering in MS1.** All `info/warn/error` lines write to both sinks. `debug` writes to stdout only when `ADI_S_DEBUG=1` env var is set; never written to `run_log.md`. | One level config = simpler. `debug` reserved for chatty implementer-only output (raw OpenAI request/response). |
| 7 | **Error taxonomy → exit code mapping.** All exception classes are already defined in prior decisions; this decision codifies the mapping at the CLI's top-level catch (see table below). | Single point of mapping = no per-module guessing. |
| 8 | **Top-level catch implementation:** `src/cli/main.ts` wraps the dispatched command in a try/catch; on catch, calls `mapErrorToExitCode(error)`, logs the failure summary, and `process.exit(code)`. Unknown errors (any non-tagged `Error`) map to exit `1` and log a stack trace. | One place to reason about exit semantics. Coverage gap (unknown error → exit 1) is intentional and visible. |

#### `run_log.md` Sample

```markdown
# Run Log — elena-voss / run_20260509_141823_a1b2

- 14:18:23 [INFO] [cli] Starting run for artist=elena-voss
- 14:18:23 [INFO] [validate] Input directory validated (3 products, 1 collection_image)
- 14:18:24 [INFO] [research] Calling OpenAI Responses API (model=gpt-5.5-medium, tools=[web_search])
- 14:18:51 [INFO] [research] Web search completed (queries=4, designLanguageCandidates=7)
- 14:18:51 [INFO] [research] Output validated against research_report schema (dataConfidence=high)
- 14:18:52 [INFO] [content] Calling OpenAI Responses API (model=gpt-5.5-medium)
- 14:19:18 [INFO] [content] Output validated against content_package schema
- 14:19:18 [INFO] [qa] Calling OpenAI Responses API (model=gpt-4.1-mini)
- 14:19:35 [INFO] [qa] QA status=passed (warnings=0, blocks=0)
- 14:19:36 [INFO] [executor] Output validated against shopify_payloads schema
- 14:19:36 [INFO] [render] Fetching design-language references (candidates=3)
- 14:19:42 [WARN] [render] Candidate skipped (url=instagram.com/p/abc, reason=403_forbidden)
- 14:19:48 [INFO] [render] Render complete (preview.html=42KB, lovable_references=2)
- 14:19:48 [INFO] [cli] Run complete (exit=0, duration=85s, totalTokens=18432)
```

#### Error Taxonomy → Exit Code Mapping

| Exit | Meaning (PRD) | Exception classes / sources |
|---|---|---|
| `0` | Success | All stages structurally completed AND QA Agent returned `status: 'passed'` or `status: 'warning'` (warnings do not block). |
| `1` | Validation / config failure | `ConfigError` (Decision 3), `PromptRenderError` (Decision 3), `AgentError` with `kind ∈ {validation_failed, no_parsed_output, refusal, network, config_missing}` (Decision 1.1 #10), Render template throw (Decision 5 #12), input directory schema fail (Decision 1.3), unknown/uncaught errors (sub-decision #8). |
| `2` | QA blocked | QA Agent's structured output `status: 'blocked'` (NOT thrown — orchestrator reads, logs, exits). |
| `3` | Push failure | Any error originating from `ShopifyClient` calls during `adi_s push`: auth failure, `metafieldDefinitionCreate` failure, `collectionCreate` failure, any per-product `created`/`failed` mix where ≥1 product is `failed`, image stage upload failures, network/timeout/429 after SDK retry exhaustion. (Decision 2 failure-semantics table.) |

#### `Logger` — Implementation Sketch

```typescript
type Stage = 'validate' | 'research' | 'content' | 'qa' | 'executor' | 'render' | 'push' | 'cli';

export class Logger {
  private redactionList: readonly string[];
  private runLogPath: string | null = null;

  constructor(redactionList: readonly string[]) {
    this.redactionList = redactionList.filter((v) => v.length >= 8);
  }

  attachRunDir(runDirPath: string): void {
    this.runLogPath = path.join(runDirPath, 'run_log.md');
  }

  info(stage: Stage, message: string, meta?: Record<string, unknown>): void {
    this.emit('INFO', stage, message, meta);
  }
  warn(stage: Stage, message: string, meta?: Record<string, unknown>): void {
    this.emit('WARN', stage, message, meta);
  }
  error(stage: Stage, message: string, meta?: Record<string, unknown>): void {
    this.emit('ERROR', stage, message, meta);
  }
  debug(stage: Stage, message: string, meta?: Record<string, unknown>): void {
    if (process.env.ADI_S_DEBUG !== '1') return;
    process.stdout.write(this.formatLine('DEBUG', stage, message, meta) + '\n');
  }

  private emit(level: 'INFO' | 'WARN' | 'ERROR', stage: Stage, message: string, meta?: Record<string, unknown>): void {
    const line = this.formatLine(level, stage, message, meta);
    process.stdout.write(line + '\n');
    if (this.runLogPath) fs.appendFileSync(this.runLogPath, line + '\n', 'utf8');
  }

  private formatLine(level: string, stage: Stage, message: string, meta?: Record<string, unknown>): string {
    const ts = new Date().toISOString().slice(11, 19);
    const metaStr = meta ? ' (' + Object.entries(meta).map(([k, v]) => `${k}=${v}`).join(', ') + ')' : '';
    const raw = `- ${ts} [${level}] [${stage}] ${message}${metaStr}`;
    return this.redact(raw);
  }

  private redact(s: string): string {
    let out = s;
    for (const secret of this.redactionList) out = out.split(secret).join('[REDACTED]');
    return out;
  }
}
```

#### Implications Locked

- **`run_log.md` is the single source of truth for "what happened in this run."** Greppable, Adidown-safe, timestamped, secret-free. Adi can paste it into a bug report or hand it to a future implementer agent.
- **No exit-code ambiguity.** Every exception class in the codebase has a documented mapping. New exception classes added later must explicitly extend the table or fall through to `1` (the safe default).
- **Secret redaction happens once, at the log-emission seam.** Module code can `logger.error('shopify', 'Auth failed', { token: env.TOKEN })` without thinking — the logger erases it before either sink sees it.
- **Stage taxonomy aligns with run-dir artifact naming.** `[research]` → `research_report.json`, `[content]` → `content_package.json`, etc. One mental model.

#### Author Confirmations & Pending Reviews

**Confirmed by Adi (locked):**

- No logging library; ~50 LOC `Logger` class as described.
- `run_log.md` line format = Adidown bullet list with timestamp / level / stage / message / optional key=value pairs.
- Exit codes 0/1/2/3 per PRD; mapping table above is the definitive source.
- Secret redaction sourced from loaded `.env` values, ≥8 chars to avoid false positives.

**Pending — must complete before Story 1:**

- **Confirm `redactionList` minimum-length threshold (8 chars).** Catches API tokens (32+ chars) and most secrets. Acceptable for Adi's actual `.env` values? Owner: Adi, before Story 1.
- **`debug` level scope.** MS1 use is narrow (raw OpenAI request/response). Implementer may want broader use; revisit if so. Owner: implementer of Story 2 (Research Agent).

## Implementation Patterns (Step 5 — Consolidated, Not Re-Specified)

The workflow's Step 5 ordinarily defines implementation patterns to ensure cross-agent consistency. **For `adi_s`, the patterns are already locked across the Step 4 decisions and would only be duplicated here.** This section is intentionally a pointer-only summary to confirm the patterns and their source decisions:

| Pattern | Where Locked |
|---|---|
| Descriptor + generic runner (no class hierarchies, no per-agent scaffolding) | Decision 1.1 #1 |
| Zod-everywhere typed schemas; `nullableOptional()` helper; CI grep guard | Decision 1.1 #4–#5; Decision 1.2 |
| Structured-output API: `client.responses.parse(...)` + `zodTextFormat(...)` | Decision 1.1 #2 |
| Fail-fast on validation; no retry on `validation_failed` | Decision 1.1 #7 |
| Source-typed exceptions: `AgentError`, `ConfigError`, `PromptRenderError`, `ImageStageUploadError` | Decisions 1.1 #10, 2, 3 |
| Filesystem-as-contract: each stage persists its output before the next runs; append-only run dirs; atomic writes | Decision 1.3 |
| Pure-function render step (no AI, no network in the function itself) | Decision 5 #1 |
| `{{var}}` prompt interpolation; no template engine; flat string-map variables | Decision 3 #7, #10 |
| Native ES tagged template literals for `preview.html` and `lovable_prompt.md` | Decision 5 #2 |
| Single `ShopifyClient` interface with `Impl` + `InMemory` flavors | Decision 2 |
| Two-sink Logger with secret redaction at the emission seam | Decision 4 |
| Idempotent push via `productByIdentifier` + `push_log.json` | Decision 2 |

No new patterns are introduced in this section. Implementers should treat the Step 4 decisions as the source of truth.

## Project Structure (Step 6)

Top-level layout. Each directory has a single, well-defined purpose; cross-cutting concerns live in named modules rather than catch-all utilities folders.

```
adi_s/
├── src/
│   ├── cli/
│   │   ├── main.ts                  # Top-level entry; commander setup; try/catch → mapErrorToExitCode
│   │   ├── commands/
│   │   │   ├── run.ts               # `adi_s run <input-dir>`
│   │   │   ├── push.ts              # `adi_s push <run-dir>`
│   │   │   ├── validate.ts          # `adi_s validate <input-dir>` (preflight, no AI)
│   │   │   └── render.ts            # `adi_s render <run-dir> [--design-mood ...] [--imagery-source ...]`
│   ├── agents/
│   │   ├── research.ts              # AgentDescriptor + mapInputToPromptVars
│   │   ├── content.ts
│   │   ├── qa.ts
│   │   └── executor.ts
│   ├── runner/
│   │   ├── runAgent.ts              # Generic descriptor runner (Decision 1.1)
│   │   └── types.ts                 # AgentDescriptor<TIn, TOut>, AgentError
│   ├── schemas/
│   │   ├── _helpers.ts              # nullableOptional()
│   │   ├── research.ts              # ResearchInputSchema, ResearchReportSchema
│   │   ├── content.ts               # ContentInputSchema, ContentPackageSchema
│   │   ├── qa.ts                    # QAInputSchema, QAReportSchema
│   │   ├── shopify.ts               # ShopifyPayloadsSchema (Executor output)
│   │   ├── brand-rules.ts           # BrandRulesSchema (Decision 3)
│   │   └── input.ts                 # InputDirectorySchema (Decision 1.3)
│   ├── persistence/
│   │   └── client.ts                # PersistenceClient: writeJson, writeText, writeBinary, readJson, atomic-write helpers (Decision 1.3)
│   ├── shopify/
│   │   ├── client.ts                # ShopifyClient interface
│   │   ├── client-impl.ts           # ShopifyClientImpl using @shopify/admin-api-client (Decision 2)
│   │   └── client-in-memory.ts      # InMemoryShopifyClient for tests
│   ├── render/
│   │   ├── render.ts                # Pure render() function (Decision 5 #1)
│   │   ├── orchestrator.ts          # Fetches reference images, base64-encodes product images, calls render(), writes artifacts via PersistenceClient
│   │   └── templates.ts             # previewHtml() and lovablePromptMd() tagged template literals (Decision 5 #2)
│   ├── prompts/
│   │   └── render.ts                # renderPrompt(template, vars, path) + PromptRenderError (Decision 3 #7)
│   ├── config/
│   │   ├── brand-rules.ts           # loadBrandRules() (Decision 3 #4)
│   │   └── env.ts                   # loadEnv() — reads from process.env, validates required keys
│   ├── logging/
│   │   └── logger.ts                # Logger class (Decision 4)
│   └── errors/
│       └── map-to-exit-code.ts      # mapErrorToExitCode() (Decision 4 #7)
├── prompts/                         # Agent prompt templates (data files, not code)
│   ├── research.md
│   ├── content.md
│   ├── qa.md
│   └── executor.md
├── config/
│   └── brand-rules.yaml             # User-edited brand rules (Decision 3 #1–#2)
├── inputs/                          # User-managed input directories (gitignored or per-user choice)
│   └── <artist-slug>/
│       ├── artist.yaml              # Confirmed facts about the artist
│       ├── products/
│       │   └── <product-slug>.{jpg,png,webp}
│       └── collection_image.{jpg,png}    # Optional
├── outputs/                         # Runtime artifacts (gitignored)
│   └── <artist-slug>/
│       └── run_<YYYYMMDD>_<HHMMSS>_<xxxx>/
│           ├── manifest.json
│           ├── research_report.json
│           ├── content_package.json
│           ├── qa_report.json
│           ├── shopify_payloads.json
│           ├── preview.html
│           ├── lovable_prompt.md
│           ├── lovable_references/
│           ├── push_log.json        # Created on first `push` against this run dir
│           ├── run_log.md
│           └── renders/             # Created only when `adi_s render` overrides are run
├── tests/
│   ├── unit/                        # Per-module tests (renderPrompt, Logger, schemas, etc.)
│   ├── integration/                 # End-to-end with InMemoryShopifyClient + recorded OpenAI fixtures
│   └── fixtures/                    # YAML brand-rules, sample input dirs, recorded API responses
├── docs/
│   ├── developer-guide.md           # Setup, Shopify custom app registration, env vars
│   └── architecture.md → _bmad-output/planning-artifacts/architecture.md (symlink or note)
├── _bmad-output/                    # BMad planning + implementation artifacts (this repo's design history)
├── _bmad/                           # BMad config + custom skill overrides
├── .env.example                     # Documents all expected env keys (no values)
├── .gitignore                       # Ignores .env, outputs/, inputs/, node_modules/
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── eslint.config.js                 # ESLint v9 flat config
└── README.md
```

### Structural Notes

- **`src/` is the only code directory.** No `lib/`, `utils/`, or `helpers/` catch-alls — every cross-cutting concern (logging, persistence, errors) has a named module.
- **`prompts/` and `config/` are sibling top-level dirs to `src/`** — both contain user/operator-editable data files. Code reads from them; users edit them.
- **`inputs/` and `outputs/` are runtime data**, both gitignored. `inputs/` is user-curated artist material; `outputs/` is fully machine-generated and append-only per Decision 1.3.
- **`tests/` mirrors `src/` loosely.** Unit tests live alongside their target module's name; integration tests are flat, named by scenario.
- **No barrel files (`index.ts` re-exports)** — direct imports from concrete files. Improves tree-shaking and click-through navigation in editors.
- **`.env.example` is committed; `.env` is not.** The example file documents the contract (what env keys exist) without exposing values.

### Initial File Sizes (Approximate, MS1)

| Module | Estimate | Notes |
|---|---|---|
| `src/runner/runAgent.ts` | ~80 LOC | Per Decision 1.1 worked example |
| `src/agents/*.ts` | ~30 LOC each | Descriptor + `mapInputToPromptVars`; logic lives in prompt + schema |
| `src/schemas/*.ts` | 50–250 LOC each | Largest is `shopify.ts` (Decision 1.2) |
| `src/persistence/client.ts` | ~150 LOC | Atomic write helpers + JSON readers |
| `src/shopify/client-impl.ts` | ~300 LOC | Wrapper over `@shopify/admin-api-client` per Decision 2 |
| `src/render/render.ts` + `templates.ts` | ~200 LOC | Pure render + two tagged-template functions |
| `src/render/orchestrator.ts` | ~120 LOC | Fetch + base64-encode + call render() + persist |
| `src/logging/logger.ts` | ~50 LOC | Per Decision 4 sketch |
| `src/prompts/render.ts` | ~30 LOC | Per Decision 3 sketch |
| `src/config/brand-rules.ts` | ~40 LOC | YAML parse + Zod validate |
| `src/cli/main.ts` + `commands/*.ts` | ~200 LOC total | Commander wiring |

Total source surface, MS1: **~2000–2500 LOC of TypeScript**, plus ~600 LOC of Zod schemas. Small, reviewable, AI-implementable.

## Architecture Validation Against PRD (Step 7)

Cross-check of the architecture's coverage against the PRD's 52 FRs and key NFRs. Each FR is mapped to the locked decision(s) that satisfy it. Gaps and unresolved items are called out at the end.

### FR Coverage Matrix

| FR# | Requirement (abridged) | Covered by |
|---|---|---|
| **Input Management** | | |
| FR1 | Parse structured input directory | Decision 1.3 (`InputDirectorySchema`); Project Structure (`inputs/<artist-slug>/`) |
| FR2 | Extract artist name, social links, notes | Decision 1.2 (`ResearchInputSchema`) |
| FR3 | Extract product name, images, optional metadata per product | Decision 1.2 (input schemas), Decision 1.3 |
| FR4 | Validate required fields before AI execution | Decision 1.3 (`adi_s validate`), Decision 1.1 #7 (fail-fast) |
| FR5 | Validate each product has ≥1 readable image in supported format | Decision 1.3 (input dir schema validates files exist + MIME-checks); Decision 2 (re-validates at upload time) |
| FR6 | Report specific validation errors with actionable messages | Decision 4 (Logger + error taxonomy); Decision 3 (`ConfigError` issues array) |
| **Research & Positioning** | | |
| FR7 | Gather artist background from social/web | Decision 5 #4 + Decision 1.1 amendment (`web_search` tool) |
| FR8 | Identify visual style | Decision 1.2 (`ResearchReportSchema.visualStyle`) |
| FR9 | Define collector appeal angle | Decision 1.2 (`collectorAppeal`) |
| FR10 | Recommend page mood, palette | Decision 1.2 (`pageMoodRecommendation`) |
| FR11 | Flag low-confidence findings (no fabrication) | Decision 1.2 (`dataConfidence` + `lowConfidenceReasons`) |
| FR12 | Distinguish confirmed facts from inferred positioning | Decision 1.2 (`factSources` structure separating `confirmedFacts` from `inferredAnalysis`) |
| **Content Generation** | | |
| FR13 | Artist story + bio in premium voice | Decision 1.2 (`ContentPackageSchema`); Decision 3 (brand rules → Content Agent) |
| FR14 | Premium, non-generic, SEO-aware product titles | Decision 1.2; Decision 3 (`forbiddenPatterns`) |
| FR15 | Descriptions per purchase mode (priced vs. contact-for-price) | Decision 1.2 (per-product field); cross-cutting concern |
| FR16 | SEO fields (meta title/desc, tags) per product | Decision 1.2 (`ContentPackageSchema.products[].seo`) |
| FR17 | CTA copy per purchase mode | Decision 1.2; Decision 3 (`requiredDisclosures.contactForPrice`) |
| FR18 | Structured output mapped to placement targets | Decision 1.2 (Executor consumes content + maps to Shopify fields) |
| FR19 | Write around missing facts without fabricating | Decision 1.2 (`factSources` separation); Decision 3 (`forbiddenClaims`) |
| **Quality Assurance** | | |
| FR20 | Brand tone evaluation | Decision 3 (brand rules → QA); Decision 1.2 (`QAReportSchema`) |
| FR21 | Detect fabricated facts | Decision 1.2 (`factSources` passed to QA for cross-check); Decision 3 |
| FR22 | Verify structural completeness | Decision 1.2 (`QAReportSchema.structuralChecks`) |
| FR23 | Verify purchase mode + CTA consistency per product | Decision 1.2; cross-cutting |
| FR24 | Pass / warning / blocked status | Decision 1.2 (`status` enum); Decision 4 (exit `2` for blocked) |
| FR25 | Actionable rejection reasons | Decision 1.2 (`QAReportSchema.issues[]` with rationale field) |
| FR26 | Block downstream when blocked | Decision 4 #7 (orchestrator reads QA `status: 'blocked'` → exit `2`) |
| FR27 | Surface warnings without blocking | Decision 4 (warnings continue; logged but no exit code change) |
| **Execution & Output** | | |
| FR28 | Complete Shopify payloads saved locally | Decision 1.2 (`ShopifyPayloadsSchema`); Decision 1.3 (`shopify_payloads.json`) |
| FR29 | Visual preview | Decision 5 (`preview.html`) |
| FR30 | Lovable-ready prompt | Decision 5 (`lovable_prompt.md`) |
| FR31 | Incorporate visual direction into preview/Lovable prompt | Decision 5 (passes `pageMoodRecommendation` + `designLanguageImagery` into render) |
| FR32 | Visual direction override regenerates only render | Decision 5 #10 (`adi_s render` standalone command + `renders/<id>/` subdirs) |
| FR33 | Structured run dir with unique run ID | Decision 1.3 (`run_<YYYYMMDD>_<HHMMSS>_<xxxx>`) |
| **Shopify Integration** | | |
| FR34 | Create draft products via API | Decision 2 (`createProductDraft`, `status: DRAFT` constant) |
| FR35 | Upload images in correct order | Decision 2 (staged upload flow, ordered media array) |
| FR36 | Assign products to artist-specific collection | Decision 2 (`collectionCreate` + product-to-collection assignment) |
| FR37 | Correct purchase mode representation per product | Decision 2 (price + tag + metafield encoding); cross-cutting |
| FR38 | Custom metafields populated | Decision 2 (`metafieldDefinitionCreate` + per-product metafields) |
| FR39 | Detect potential duplicate products | Decision 2 (`productByIdentifier` lookup against `adi_s.product_slug` metafield) |
| FR40 | Persist payloads locally for retry without re-running AI | Decision 1.3 + Decision 2 (`push` reads from `shopify_payloads.json`; `push_log.json` records progress) |
| **CLI Interface** | | |
| FR41 | `adi_s run <input-dir>` (local only, no Shopify) | Decision 6 (`src/cli/commands/run.ts`); Decision 2 (push is separate) |
| FR42 | `adi_s push <output-dir>` | Decision 6 (`src/cli/commands/push.ts`); Decision 2 |
| FR43 | `adi_s validate <input-dir>` (no AI tokens) | Decision 6 (`src/cli/commands/validate.ts`) |
| FR44 | Human-readable progress lines during execution | Decision 4 (Logger stdout sink); Decision 4 sample shows the line shape |
| FR45 | Final review summary (pass/warning/blocked, paths, issues) | **Partial coverage — see Gap #1 below** |
| FR46 | Meaningful exit codes (0/1/2/3) | Decision 4 (mapping table is definitive) |
| FR47 | Load credentials from `.env`; fail early on missing | Decision 6 (`src/config/env.ts`); Decision 4 (`ConfigError` → exit `1`) |
| **Workflow Orchestration** | | |
| FR48 | Sequential agent execution (R→C→Q→E) | Decision 1.1 (runner orchestrates); Decision 1.3 (filesystem chain) |
| FR49 | Halt + report when agent cannot proceed | Decision 1.1 #10 (`AgentError`); Decision 4 (exit code mapping) |
| FR50 | Adi can provide guidance and retry a failed agent step | **Partial coverage — see Gap #2 below** |
| FR51 | Persist intermediate outputs at each agent stage | Decision 1.3 (filesystem-as-contract; every stage's output written before next runs) |
| FR52 | Per-product purchase mode through entire pipeline | Decision 1.2 (per-product field at every schema layer); Decision 2 (encoding); cross-cutting |

### NFR Coverage Summary

| NFR Area | Covered by |
|---|---|
| **Security** — `.env`-only secrets, no leaks in outputs/logs/payloads | Decision 4 (Logger redaction); Decision 6 (`.env.example` committed, `.env` gitignored); Decision 2 (drafts-only structurally enforced) |
| **Integration Reliability** — Shopify rate-limit handling, partial-failure tolerance | Decision 2 (SDK retry, per-product `failed`/`created` mix continues, `push_log.json` enables idempotent re-run) |
| **Data Integrity** — disk-first between agents, append-only, deterministic | Decision 1.3 (atomic writes, append-only run dirs); Decision 5 #7 (deterministic templates) |
| **Maintainability** — agent prompts and brand rules as data files, independently testable | Decision 3 (YAML brand rules; `prompts/` data files); Decision 1.1 (single mock surface for `runAgent`); Decision 2 (`InMemoryShopifyClient` for tests) |

### Gaps & Unresolved Items

**Gap #1 — FR45 Final Review Summary (partial coverage):**

The architecture currently relies on the Logger's stdout/`run_log.md` lines to satisfy FR45. The PRD asks for "a final review summary showing pass/warning/blocked status, output paths, and issues." A single ending log line ("Run complete (exit=0, duration=85s, totalTokens=18432)") is not the same as a structured summary that lists each output artifact's path and any QA warnings/issues.

**Recommended resolution (lock as a Decision 4 amendment OR address in MS1 Story 7):**

Add a **`renderFinalSummary()` function** invoked at end of `adi_s run` (after Render completes) that prints to stdout (NOT to `run_log.md` — `run_log.md` is the line-by-line trail; the summary is a one-shot end-cap). Format:

```
========================================
ADI_S RUN COMPLETE — elena-voss
========================================
Run ID:    run_20260509_141823_a1b2
Duration:  85s
Status:    PASSED (with 1 warning)
Exit code: 0

Outputs:
  - outputs/elena-voss/run_20260509_141823_a1b2/research_report.json
  - outputs/elena-voss/run_20260509_141823_a1b2/content_package.json
  - outputs/elena-voss/run_20260509_141823_a1b2/qa_report.json
  - outputs/elena-voss/run_20260509_141823_a1b2/shopify_payloads.json
  - outputs/elena-voss/run_20260509_141823_a1b2/preview.html
  - outputs/elena-voss/run_20260509_141823_a1b2/lovable_prompt.md
  - outputs/elena-voss/run_20260509_141823_a1b2/lovable_references/ (2 images)

QA Warnings (1):
  - product[2024-03]: Description uses "exquisite" (forbidden pattern). Suggested rewrite: ...

Next steps:
  1. Open preview.html to review the visual page draft
  2. Run: adi_s push outputs/elena-voss/run_20260509_141823_a1b2/
```

Owner: implementer of CLI (Story 1) or final-summary story (Story 7). Implementation is ~40 LOC; reads from `manifest.json` + `qa_report.json` + scans run dir for output files.

**Gap #2 — FR50 Per-Step Retry (partial coverage):**

The architecture supports re-running the full pipeline (`adi_s run` again on the same input dir creates a new run dir; the previous one is preserved). It does NOT support "Adi adjusts the brand rules / artist notes / prompt and retries only the Content step against the existing Research output." Currently the only ways to "retry":

1. Re-run from scratch (re-spends Research tokens).
2. Manually invoke a single agent via `node` REPL or test fixtures (not a user-facing path).

**Recommended resolution (defer to MS1b OR lock as a small amendment now):**

Two viable paths:

- **Option A (defer to MS1b):** Document FR50 as "satisfied at coarse granularity (whole-run retry preserves prior runs); per-step retry is MS1b." Acceptable because MS1's value prop is end-to-end automation, not iterative refinement of mid-pipeline outputs. Adi's typical workflow is "first run is good enough" — when it isn't, he tweaks input + re-runs. Token cost of one Research re-run is small.
- **Option B (small amendment now):** Add `adi_s run <input-dir> --resume-from <step>` flag that reads existing run dir's earlier-stage outputs and re-invokes from `<step>` onward. New run dir is still created (append-only). Implementation: ~60 LOC in `src/cli/commands/run.ts`; relies on existing schemas and runner. Worth it IF Adi expects to iterate frequently in MS1.

Either resolution is fine — the gap is documented; we just need to declare which path.

**Open questions for Adi to resolve before MS1 Story 1:**

- **FR45 resolution:** Lock the `renderFinalSummary()` shape now (with the format above as a starting point), or treat as Story-7 implementation detail?
- **FR50 resolution:** Option A (defer) or Option B (`--resume-from` flag) for MS1?

### Validation Verdict

**51 of 52 FRs are fully covered by locked decisions. 1 FR (FR45) has partial coverage with a clear resolution path. 1 FR (FR50) has partial coverage with a documented choice (defer vs. add now).** All NFRs are covered.

The architecture is **ready for implementation** pending resolution of FR45 + FR50. Neither blocks the start of Story 1 (project initialization), Story 2 (Research Agent), Story 3 (Content Agent), or Story 4 (QA Agent) — they only affect Story 1's CLI surface (FR50) and Story 7's CLI summary (FR45).

## Workflow Closeout (Step 8)

Architecture workflow complete. All 8 architectural decisions locked. 51 of 52 FRs fully covered; 2 partial coverage items have documented resolution paths.

**Next BMad phase:** Epics & Stories — translate the architecture and PRD into a sprint backlog using `bmad-create-epics-and-stories`.

**Recommended pre-implementation actions (collected from across all decisions):**

1. **Adi — Shopify custom app registration** (Decision 2) — register at `partners.shopify.com`, install on store, copy credentials to `.env`.
2. **Adi — confirm existing-products policy** (Decision 2) — store empty OR backfill `adi_s.product_slug` metafields manually before first push.
3. **Adi — draft initial `config/brand-rules.yaml`** (Decision 3) — refine voice/claims based on actual Guzmmelier brand voice.
4. **Adi — resolve FR45 + FR50** (this Step 7) — choose resolution path for final review summary and per-step retry.
5. **Implementer — verify OpenAI Responses API tool-call shape** (Decision 5) — smoke-test `tools: [{ type: 'web_search' }]` with structured output before Story 2.
6. **Adi + UX (Sally) — `preview.html` design pass** (Decision 5) — review against real artist data during Story 5/6.
7. **Adi — Lovable prompt structure validation** (Decision 5) — first generated prompt fed to actual Lovable session, iterate if needed.

All other decisions are fully locked and require no further confirmation.

---

## Amendment — Decision 1.2 #7: Product Grouping via Series Collections

**Date:** 2026-05-14  
**Status:** Locked  
**Requested by:** Adi

### Decision

Products may optionally declare a `group` field (a URL-safe slug string, e.g. `"summer-bronze"`). Products that share a `group` value form a named **series collection** in Shopify.

**Collection assignment rules (non-negotiable):**
- Every product, grouped or not, is always assigned to the **artist collection** (unchanged from Decision 2).
- Grouped products are additionally assigned to their **series collection**.
- There is no catch-all / "Works" collection. Ungrouped products live in the artist collection only.

### Input Layer Changes

`product.yaml` gains one optional field:

```yaml
group: "summer-bronze"   # optional; omit for standalone products
```

The series collection title is derived automatically: slug → title-cased label (e.g. `summer-bronze` → `"Summer Bronze"`). No separate `groupLabel` field needed — this keeps `product.yaml` minimal.

`ProductYamlSchema` (`src/schemas/input.ts`):

```typescript
group: nullableOptional(z.string().regex(/^[a-z0-9-]+$/, 'group must be a lowercase slug'))
```

`ProductInput` in `src/schemas/shared.ts`:

```typescript
group: nullableOptional(z.string())
  .describe('Series slug. Products sharing this value are assigned to a named series collection in Shopify in addition to the artist collection. Null = artist collection only.')
```

### Executor / Payload Layer Changes

`ShopifyPayloadsSchema` gains a `seriesCollections` array alongside `artistCollection`:

```typescript
export const ShopifyPayloadsSchema = z.object({
  artistSlug: z.string(),
  artistCollection: z.object({ ... }),  // unchanged
  seriesCollections: z.array(z.object({
    handle: z.string(),           // e.g. "elena-voss--summer-bronze"
    title: z.string(),            // e.g. "Summer Bronze"
    productSlugs: z.array(z.string()),  // slugs of products in this series
  })),
  products: z.array(ShopifyProductPayload),  // unchanged; each product now has collectionHandles[]
});
```

Each `ShopifyProductPayload` gains a `collectionHandles` field (replacing the single `collectionHandle`):

```typescript
collectionHandles: z.array(z.string())
  .describe('Collections this product belongs to. Always includes the artist collection handle. Also includes its series collection handle if group is set.')
```

**Series collection handle convention:** `{artistSlug}--{groupSlug}` — namespaced under the artist to avoid cross-artist handle collisions in Shopify.

### Push Layer Changes

The Shopify push client:
1. Creates (or skips-if-exists) the artist collection — unchanged.
2. For each unique `group` value in the run, creates (or skips-if-exists) its series collection using the same idempotency pattern (`adi_s.series_slug` metafield on the collection).
3. Assigns each product to all collections in its `collectionHandles[]`.

### Research Agent (Non-Binding Suggestions)

The Research Agent may emit a `groupingSuggestions[]` field in `ResearchReportSchema`:

```typescript
groupingSuggestions: z.array(z.object({
  productSlugs: z.array(z.string()),
  rationale: z.string(),
})).optional()
```

These appear in the CLI review summary as informational hints. They never auto-set the `group` field. Adi controls grouping exclusively through `product.yaml`.

### Shopify / Theme Layer

Shopify does not support native parent/child collection relationships. Series collections are flat Shopify collections. The Lovable prompt receives the `seriesCollections` structure so it can render series navigation on the artist page (e.g. "Browse by series: Summer Bronze | Untitled Figures"), with each series linking to its own collection URL. This is standard gallery theme practice.

### What Does NOT Change

- Products remain individual Shopify products. No Combined Listings / variant merging.
- Idempotency key is still `adi_s.product_slug` per product — unchanged.
- `push_log.json` logs per-product — unchanged.
- `purchaseMode` flows per-product — unchanged. QA does not require same `purchaseMode` within a group (a series may mix priced and contact-for-price pieces).
