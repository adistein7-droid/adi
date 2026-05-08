# adi_s — Developer Guide

**Audience:** the AI implementer (or a future human dev) building MS1 from the architecture spec.
**Status:** reflects locked architecture decisions as of 2026-05-07. Sections marked _(TBD)_ depend on architecture decisions still in progress; do not implement those areas until the corresponding decision is locked.

This document is a **navigation aid**, not a substitute for the architecture spec. The architecture spec at `_bmad-output/planning-artifacts/architecture.md` is the source of truth. When this guide and the spec disagree, the spec wins.

---

## Quick orientation

**adi_s** is a single-user TypeScript CLI that runs four sequential AI agents (Research → Content → QA → Executor) over an artist's input directory and produces:

1. Shopify draft-product payloads as JSON (later pushed to Shopify via a separate command).
2. A rendered HTML preview and a Lovable-ready markdown prompt.

The pipeline is **filesystem-as-contract**: every agent persists its output to disk before the next agent runs. The run directory IS the pipeline state.

Three commands: `validate`, `run`, `push`. `run` never touches external systems. `push` only reads from disk.

**Stack** (locked in architecture Step 3):
- Node.js 24 LTS, TypeScript ESM strict, ES2022
- Commander.js for CLI
- OpenAI SDK 6.x — **Responses API only**, never Chat Completions
- Zod v4 — `import { z } from 'zod/v4'` exclusively
- `@shopify/shopify-api` 13.x
- vitest, tsx, tsup, eslint v9 (flat config), prettier

**No `dotenv`** — Node 20+ supports `node --env-file=.env` natively.

---

## Project layout

```
adi_s/
  src/
    cli/
      index.ts                 # entry point (CommanderJS root)
      commands/
        validate.ts
        run.ts
        push.ts
    agents/
      research.ts              # AgentDescriptor (data-only)
      content.ts
      qa.ts
      executor.ts
    runner/
      runAgent.ts              # the generic runner (the heart of the system)
      types.ts                 # AgentDescriptor, RunContext, etc.
      errors.ts                # AgentError class & error kinds
      prompts.ts               # prompt template loading & interpolation
      nulls.ts                 # stripNulls helper
    schemas/
      _helpers.ts              # nullableOptional() and friends
      shared.ts                # cross-cutting types (PurchaseMode, ProductInput, ...)
      input.ts                 # input directory schema (for `validate`)
      research.ts              # ResearchInputSchema, ResearchReportSchema
      content.ts               # ContentInputSchema, ContentPackageSchema
      qa.ts                    # QAInputSchema, QAReportSchema
      shopify.ts               # ExecutorInputSchema, ShopifyPayloadsSchema
      manifest.ts              # ManifestSchema
    persistence/
      client.ts                # PersistenceClient interface + filesystem impl
      atomic.ts                # atomic write helpers
      manifest.ts              # manifest read/update helpers
    rendering/
      preview.ts               # renderPreviewHtml(payloads) -> string
      lovable.ts               # renderLovablePrompt(payloads) -> string
    shopify/
      client.ts                # @shopify/shopify-api wrapper (Decision 2)
      mapping.ts               # ShopifyProductPayload -> API request shape (Decision 2)
    config/
      load.ts                  # config + .env loading
    logging/
      logger.ts                # progress + run_log.md (Decision 4)
  prompts/
    research.md
    content.md
    qa.md
    executor.md
  brand/
    rules.md                   # (TBD format — Decision 3)
  outputs/                     # gitignored
  tests/
  package.json
  tsconfig.json
  eslint.config.js
  .env.example
  .gitignore
```

> Final layout may shift slightly during implementation but the conceptual grouping is fixed.

---

## The two patterns you must internalize

### 1. Descriptor + generic runner (Decision 1.1)

Every agent is a plain-object **descriptor** declaring its name, schemas, prompt template, model, and output filename. A single generic `runAgent()` function handles ALL the scaffolding (load prompt → call OpenAI with structured output → validate → persist → log).

You will never write a custom agent function. You write descriptors. If you find yourself wanting to write a one-off agent function, stop and ask why the runner doesn't fit.

**The Anatomy of an Agent** (worked example with all four artifacts) is in `architecture.md` under Decision 1.1. **Read it before you touch agent code.**

The Executor agent produces ONLY `shopify_payloads.json`. Preview HTML and Lovable prompt are NOT agent outputs — they are produced by a separate `renderArtifacts()` step (in `src/rendering/`) that reads the JSON. This decoupling is what makes "visual direction override" trivial.

### 2. Structural fact-vs-inference separation (Decision 1.2)

Every agent output schema separates verified facts from inferred analysis at the top level:

- `ResearchReport` has `verifiedFacts` and `inferredAnalysis`.
- `ContentPackage` carries both forward as `factSources` (read-only pass-through using `.shape`) and adds `generatedCopy`.
- The QA Agent validates that every factual claim in `generatedCopy.*` traces back to `factSources.verifiedFacts`.

**You enforce this primarily through `.describe()` strings in the schemas.** OpenAI's structured-output API passes those descriptions to the model. They are part of the prompt, not just documentation.

The full schema sketches are in `architecture.md` under Decision 1.2.

---

## Critical rules — DO NOT VIOLATE

These are the things that will silently break in production if you get them wrong. Each is enforced by a runtime check, a CI rule, or both.

### Rule 1: `nullableOptional()` for every optional field in agent schemas

OpenAI structured outputs reject bare `.optional()`. Use the `nullableOptional()` helper from `src/schemas/_helpers.ts`:

```typescript
import { nullableOptional } from './_helpers.js';

export const Foo = z.object({
  required_field: z.string(),
  optional_field: nullableOptional(z.string()),  // CORRECT
  // optional_field: z.string().optional(),     // WRONG — will throw at runtime
});
```

**CI enforcement:** the test suite runs:
```bash
! rg -n '\.optional\(\)(?!\.nullable\(\))' src/schemas/
```
A bare `.optional()` in any schema file fails the build.

### Rule 2: `import { z } from 'zod/v4'` — never bare `'zod'`

Mixing `zod/v3` and `zod/v4` in the same file produces type errors that look correct. Project-wide rule: **always `'zod/v4'`**. Eslint rule should ban bare `'zod'` imports.

### Rule 3: OpenAI Responses API only, never Chat Completions

The runner calls `client.responses.parse({ ... text: { format: zodTextFormat(schema, name) } })`. Result is at `rsp.output_parsed`. Refusal is at `rsp.refusal`.

Do NOT use `client.chat.completions.parse()` anywhere.

### Rule 4: Generic functions over Zod schemas need explicit casts

```typescript
function parseWith<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  return schema.parse(data) as z.infer<T>;  // <-- the cast is REQUIRED
}
```

Without the cast TypeScript silently widens the return to `any`. The runner's return type, the persistence client's `readJson`/`writeJson`, and any future helper that takes a Zod schema all need this pattern. **Type tests in `tests/types.test-d.ts`** prove the cast works (red-green this on day one).

### Rule 5: Never call `fs` directly for run-dir files

All run-directory file I/O goes through `PersistenceClient`. The client owns:
- Atomic writes (write to `.tmp`, rename).
- Schema validation on every read AND write.
- Filename constants (no string literals scattered across the codebase).

Direct `fs.writeFile` / `fs.readFile` calls are an immediate code-review block.

### Rule 6: No retry on validation failure

If `runAgent`'s parse throws, the pipeline halts. We do NOT retry the model. Validation failure means the prompt or schema is wrong — retrying burns tokens and hides the bug.

(Network failure and explicit `refusal` are different — retry policy for those is part of the error-taxonomy decision (Decision 4) and is currently `no retry, fail fast` by default.)

### Rule 7: Run directories are append-only

The system never modifies or deletes a previous run's output files. Each `adi_s run` creates a fresh directory with a unique id (`run_YYYYMMDD_HHMMSS_xxxx`).

`manifest.json` is the only file written more than once during a run, and every update goes through `PersistenceClient.updateManifest()` which is atomic.

---

## How to add or modify an agent

### Adding a new agent

1. Add input/output schemas to `src/schemas/<name>.ts`. Use `verifiedFacts` / `inferredAnalysis` / pass-through patterns where applicable. Use `.describe()` aggressively. Use `nullableOptional()` for optionals.
2. Create `prompts/<name>.md` with the prompt template. Variables in `{{...}}` come from the input schema fields. _(Exact template engine TBD — Decision 3.)_
3. Create the descriptor in `src/agents/<name>.ts`:
    ```typescript
    export const fooAgent: AgentDescriptor<...> = {
      name: 'foo',
      inputSchema: FooInputSchema,
      outputSchema: FooReportSchema,
      schemaName: 'foo_report',
      promptTemplatePath: 'prompts/foo.md',
      model: '<from config>',
      outputFile: 'foo_report.json',
    };
    ```
4. Wire it into the pipeline in `src/cli/commands/run.ts` (sequence order matters — the next agent's input often references the previous agent's output).
5. Add unit tests in `tests/agents/<name>.test.ts` using a fake `OpenAI` and in-memory `PersistenceClient`.

### Modifying an existing schema

1. Update the schema in `src/schemas/<area>.ts`.
2. Run the test suite — TypeScript will surface every place that consumes the changed shape.
3. Pay attention to pass-through reuses (`OtherSchema.shape.foo`) — those refactor automatically. If a test breaks because a field was renamed, that's the schema doing its job.
4. If you're changing the `ContentPackage`, the QA Agent's prompt template likely needs an update too (its scan logic targets specific paths in the content package).

---

## How to test

```bash
npm test           # vitest
npm run test:types # tsc --noEmit + type-level dtslint
npm run lint       # eslint
npm run typecheck  # tsc --noEmit
```

**Test boundary for an agent:**
1. Build a `RunContext` whose `openai` is a stub returning a canned `{ output_parsed }`.
2. Use an in-memory `PersistenceClient` (a `Map<filename, parsed>`).
3. Call `runAgent(researchAgent, input, ctx)`.
4. Assert the returned shape and the contents of the in-memory persistence map.

**Type tests** prove that:
- `runAgent(researchAgent, ...)` returns `ResearchReport`, not `any`.
- `PersistenceClient.readJson(file, schema)` returns `z.infer<typeof schema>`, not `any`.

---

## Pre-implementation checklist

These are NOT-CODE items that block Story 1. Do not start implementation until they're checked.

- [ ] **`.describe()` prompt review.** Every `.describe()` string in `src/schemas/*.ts` is part of the prompt the LLM receives. Mark must walk through them with the Architect and approve or rewrite each one. Without this, the schemas ship with prompts written by Claude, not by the brand owner.
- [ ] **Brand rules document.** `QAInputSchema.brandRules` references `voicePrinciples`, `bannedPhrases`, `requiredCapabilities`. Without a populated brand rules file, the QA Agent will guess. This is the single biggest determinant of QA approve/reject quality. Decision 3 will lock the file format; Mark provides content.
- [ ] **Decision 1.4 locked** (per-agent model selection).
- [ ] **Decision 2 locked** (Shopify metafields, retry, rate-limit).
- [ ] **Decision 3 locked** (brand rules format, prompt template engine, config file format).
- [ ] **Decision 4 locked** (logging library, error taxonomy → exit codes).
- [ ] **Decision 5 locked** (preview HTML rendering approach).

When all are checked, Story 1 ("Project scaffolding & init") is unblocked. The rest of the stories follow the architecture decisions in order.

---

## Confirmed business constraints (from Decision 1.2 author confirmations)

These are **non-negotiable** at the implementation level. They are encoded in the schemas; never override them.

| Constraint | Value | Where enforced |
|---|---|---|
| Purchase modes | exactly `priced` and `contact_for_price` | `PurchaseMode` enum in `shared.ts` |
| Priced CTA copy | exact string `"Add to Cart"` | `ProductCopy.ctaCopy` `.describe()` in `shared.ts` |
| Contact-for-price CTA copy | exact string `"Inquire About This Piece"` | same |
| `metaTitle` max length | 70 characters | `SEOFields` in `shared.ts` |
| `metaDescription` max length | 160 characters | `SEOFields` in `shared.ts` |
| QA `pass` semantics | pipeline proceeds | `QAReportSchema.status` enum + downstream gating |
| QA `warning` semantics | pipeline proceeds; warnings surface in CLI | same |
| QA `blocked` semantics | pipeline halts; exit code 2 | same |
| Concurrent-run protection | NONE in MS1 | by policy; not enforced in code |
| Auto-cleanup of old runs | NONE in MS1 | append-only contract |

---

## Where things still need to be decided

| Area | Decision | Blocks |
|---|---|---|
| Per-agent model selection | 1.4 | implementation of any agent |
| Brand rules file format | 3 | `QAInputSchema.brandRules` population |
| Prompt template engine + interpolation | 3 | every agent's prompt loading |
| Config file format | 3 | `RunContext.config` |
| Shopify integration details (metafields, retry, rate-limit) | 2 | `push` command, executor schema specifics |
| Logging library + `run_log.md` line format | 4 | every agent emits progress |
| Error taxonomy → CLI exit code mapping | 4 | error wrapping in `runAgent` and CLI |
| Preview HTML rendering approach | 5 | `src/rendering/preview.ts` |

Until those decisions are locked, do not implement code in those areas. Stub interfaces are fine; concrete implementations are not.

---

## When in doubt

- **The architecture doc wins.** When this guide and `architecture.md` disagree, follow the architecture doc.
- **Boring choice wins.** Any decision not explicitly locked should default to the simpler, better-documented, longer-established option.
- **Schema validation wins.** When data flows between agents or to/from disk, always validate. Never trust an upstream output without a schema parse.
- **Ask the Architect agent before deviating.** If a locked decision feels wrong while you're implementing, that's a checkpoint, not a green light to improvise.
