---
stepsCompleted: [1, 2, 3]
lastStep: 4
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

**Confirmed by Mark (locked):**

- **Purchase modes for MS1:** exactly two — `priced` and `contact_for_price`. No `auction`, `sold`, `reserved`, or `pre-order` modes in MS1. Adding more later requires schema changes affecting every agent.
- **SEO field length limits:** `metaTitle.max(70)`, `metaDescription.max(160)`. These apply across all agent outputs and Shopify payloads.
- **QA gate semantics:** `pass` and `warning` both allow the pipeline to proceed; only `blocked` halts. Warnings are surfaced in the CLI review summary.
- **CTA phrasing per purchase mode:** exact strings `"Add to Cart"` (priced) and `"Inquire About This Piece"` (contact_for_price), per PRD. Encoded into `ProductCopy.ctaCopy` schema description.

**Pending — must complete before MS1 Story 1 (implementation start):**

- **Schema-description prompt review.** Every `.describe()` string in `src/schemas/*.ts` is part of the prompt the LLM receives. Mark must review each one as a prompt (not as code) and confirm or rewrite. Owner: Mark + Architect, jointly. Estimated effort: ~20 minutes review pass.
- **Brand rules document (Decision 3 dependency).** Decision 1.2's QA schema references `brandRules.voicePrinciples`, `brandRules.bannedPhrases`, `brandRules.requiredCapabilities`. Without a populated brand rules file, both the Content Agent and the QA Agent will guess what "premium gallery voice" means, producing inconsistent rejections and approvals across runs. This is the single most likely source of high QA-rejection rates in early MS1 testing. Owner: Mark, with Tech Writer/UX support. Cannot be deferred past Decision 3.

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
| 8 | **Auto-cleanup of old runs:** **NOT in MS1.** Append-only is the contract. Deferred to MS1b (`adi_s clean --retain-last N` or similar). | Confirmed by Mark. Real disk pressure won't appear at MS1 scale. |
| 9 | **Concurrent-run protection:** **NOT in MS1.** No file locking, no PID files, no exclusion. Two parallel `adi_s run` invocations would create distinct run dirs but both compete for OpenAI quota. | Confirmed by Mark. Single-user tool; "don't do that" is a sufficient policy. |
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
