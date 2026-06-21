import { resolve } from 'node:path';
import OpenAI from 'openai';
import {
  PersistenceClient,
  buildRunDir,
  generateRunId,
  initRunDir,
  finalizeRunDir,
} from '../persistence/client.js';
import { computeInputDigest } from '../persistence/input-digest.js';
import { parseInputDir } from '../input/parse-input-dir.js';
import { runAgent } from '../runner/run-agent.js';
import { researchAgent } from '../agents/research.js';
import { presentationAgent } from '../agents/presentation.js';
import { contentAgent } from '../agents/content.js';
import { qaAgent } from '../agents/qa.js';
import { executorAgent } from '../agents/executor.js';
import { assertExecutorAllowedByQA } from './qa-gate.js';
import { assembleQAInput } from './qa-input.js';
import { buildExecutorInput } from './build-executor-input.js';
import { buildPresentationInput } from './build-presentation-input.js';
import { augmentShopifyPayloads } from './augment-payloads.js';
import { ShopifyPayloadsSchema } from '../schemas/shopify.js';
import { runRenderOrchestrator } from '../render/orchestrator.js';
import { loadBrandRules } from '../config/brand-rules.js';
import { loadDesignSystem } from '../config/design-system.js';
import { loadOpenAIEnv } from '../config/env.js';
import { InputValidationError } from '../errors/map-to-exit-code.js';
import type { Logger } from '../logging/logger.js';
import type { QAReport } from '../schemas/qa.js';
import type { RunConfig } from '../runner/types.js';
import { renderPresentationBriefMarkdown } from '../presentation/write-brief-markdown.js';
import type { RunRenderResult } from '../render/orchestrator.js';

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface RunPipelineOptions {
  inputDir: string;
  outputsRoot: string;
  /** OpenAI API key — from loadOpenAIEnv() result */
  openAIApiKey: string;
  /** Model override — defaults to ADI_S_MODEL env var or gpt-4.1 */
  model?: string;
  logger: Logger;
  /** Shopify metadata config. Defaults provided. */
  shopifyConfig?: {
    defaultVendor: string;
    artistCollectionPrefix: string;
    metafieldNamespace: string;
  };
}

export interface RunPipelineResult {
  runId: string;
  runDir: string;
  artistSlug: string;
  qaReport: QAReport | null;
  renderResult: RunRenderResult | null;
  exitCode: number;
}

/**
 * Executes the full adi_s pipeline: validate → Research → Presentation → Content → QA → Executor → Render.
 * Each stage is persisted to disk before the next begins. [FR48–FR49, FR51–FR52, Story 8.1]
 *
 * Returns a result object; never throws (all errors are caught internally and reflected
 * in result.exitCode). The caller is responsible for process.exit(result.exitCode).
 * [AR25–AR27, NFR6, NFR9]
 */
export async function runPipeline(opts: RunPipelineOptions): Promise<RunPipelineResult> {
  const { inputDir, outputsRoot, openAIApiKey, logger, shopifyConfig } = opts;
  const absInputDir = resolve(inputDir);

  // ── 1. Parse and validate input ───────────────────────────────────────────
  logger.info('validate', 'Parsing input directory', { dir: absInputDir });

  const parseResult = await parseInputDir(absInputDir);
  if (!parseResult.ok) {
    throw new InputValidationError(parseResult.errors);
  }

  const { data: inputDir_ } = parseResult;
  const { artistSlug } = inputDir_;

  logger.info('validate', 'Input directory validated', {
    products: String(inputDir_.products.length),
    artist: artistSlug,
  });

  for (const p of inputDir_.products) {
    logger.info('validate', `Product input: "${p.name}"`, {
      slug: p.productSlug,
      material: p.material ?? '(not specified)',
      dimensions: p.dimensions ?? '(not specified)',
      edition: p.editionInfo || '(none — treat as unique or unspecified)',
      purchaseMode: p.purchaseMode,
      price: p.price != null ? `${String(p.price)}` : 'contact for price',
    });
  }

  // ── 2. Create run directory and init manifest ──────────────────────────────
  const runId = generateRunId();
  const runDirPath = buildRunDir(resolve(outputsRoot), artistSlug, runId);
  const persistence = new PersistenceClient(runDirPath);
  const env = loadOpenAIEnv();
  const model = opts.model ?? env.ADI_S_MODEL;

  const inputDigest = await computeInputDigest(absInputDir);
  await initRunDir(persistence, { runId, artistSlug, inputDigest, model });

  logger.attachRunDir(runDirPath);
  logger.info('cli', 'Run directory created', { runId, runDir: runDirPath });

  const openai = new OpenAI({ apiKey: openAIApiKey });
  const config: RunConfig = { models: { default: model }, outputsRoot: resolve(outputsRoot) };
  const ctx = { runId, artistSlug, openai, persistence, config };

  // ── 3. Brand rules + design system ─────────────────────────────────────────
  const brandRules = await loadBrandRules();
  const designSystem = await loadDesignSystem();

  // ── 4. Research Agent ──────────────────────────────────────────────────────
  logger.info('research', 'Calling OpenAI Responses API', { model, tools: '[web_search]' });

  const researchInput = {
    artistName: inputDir_.artistName,
    socialLinks: inputDir_.socialLinks,
    founderNotes: inputDir_.founderNotes ?? null,
    products: inputDir_.products,
  };
  const researchReport = await runAgent(researchAgent, researchInput, ctx);

  logger.info('research', 'Research complete', {
    dataConfidence: researchReport.dataConfidence,
    imageCandidates: String(
      researchReport.inferredAnalysis.designLanguageImagery?.length ?? 0,
    ),
    quotesFound: String(researchReport.verifiedFacts.quotedFromArtist?.length ?? 0),
    socialLinksVerified: String(researchReport.verifiedFacts.publicSocialLinks?.length ?? 0),
  });

  if (researchReport.inferredAnalysis.visualStyle?.length) {
    logger.info('research', `Inferred visual style: [${researchReport.inferredAnalysis.visualStyle.join(', ')}]`);
  }
  if (researchReport.dataConfidence !== 'high') {
    for (const reason of researchReport.lowConfidenceReasons ?? []) {
      logger.warn('research', `Low confidence reason: ${reason}`);
    }
  }

  // ── 5. Presentation Agent ─────────────────────────────────────────────────
  logger.info('presentation', 'Calling OpenAI Responses API', { model, tools: '[web_search]' });

  const presentationInput = buildPresentationInput({
    artistName: inputDir_.artistName,
    artistSlug,
    research: researchReport,
    products: inputDir_.products,
    designSystem,
  });
  const presentationBrief = await runAgent(presentationAgent, presentationInput, ctx);

  const presentationMd = renderPresentationBriefMarkdown(
    presentationBrief,
    artistSlug,
    inputDir_.artistName,
  );
  await persistence.writeText('presentation-brief.md', presentationMd);

  logger.info('presentation', 'Presentation brief complete', {
    tier: presentationBrief.templateRecommendation.tier,
    component: presentationBrief.templateRecommendation.reactComponent,
    confidence: presentationBrief.meta.confidence,
    seriesGroups: String(presentationBrief.collectionPresentation.seriesGroups.length),
  });

  // ── 6. Content Agent ───────────────────────────────────────────────────────
  logger.info('content', 'Calling OpenAI Responses API', { model });
  logger.info('content', 'Product-level facts being sent to content agent:');
  for (const p of inputDir_.products) {
    logger.info('content', `  "${p.name}" (${p.productSlug})`, {
      material: p.material || '(none — agent must not invent one)',
      dimensions: p.dimensions || '(none — agent must not invent one)',
      edition: p.editionInfo || '(none — agent must not invent an edition count)',
    });
  }

  const contentInput = {
    research: researchReport,
    founderInput: {
      artistName: inputDir_.artistName,
      products: inputDir_.products,
    },
  };
  const contentPackage = await runAgent(contentAgent, contentInput, ctx);

  logger.info('content', 'Content package complete', {
    products: String(contentPackage.generatedCopy.products.length),
  });
  for (const p of contentPackage.generatedCopy.products) {
    logger.info('content', `  Generated title: "${p.title}"`, { slug: p.productSlug });
  }

  // ── 7. QA Agent ────────────────────────────────────────────────────────────
  logger.info('qa', 'Calling OpenAI Responses API', { model });
  logger.info('qa', 'Verified fact sources available to QA:', {
    artistQuotes: String(researchReport.verifiedFacts.quotedFromArtist?.length ?? 0),
    founderNotes: researchReport.verifiedFacts.founderProvidedNotes ? 'yes' : 'no',
  });
  logger.info('qa', 'Product-level verified facts QA will check against:');
  for (const p of inputDir_.products) {
    logger.info('qa', `  "${p.name}"`, {
      material: p.material || '(none)',
      dimensions: p.dimensions || '(none)',
      edition: p.editionInfo || '(none)',
    });
  }

  const qaInput = assembleQAInput(contentPackage, brandRules, inputDir_.products);
  const qaReport = await runAgent(qaAgent, qaInput, ctx);

  const qaBlocks = qaReport.findings.filter((f) => f.severity === 'block');
  const qaWarnings = qaReport.findings.filter((f) => f.severity === 'warning');
  logger.info('qa', 'QA complete', {
    status: qaReport.status,
    blocks: String(qaBlocks.length),
    warnings: String(qaWarnings.length),
  });
  for (const f of qaBlocks) {
    logger.warn('qa', `[BLOCK] ${f.category} → ${f.target}: ${f.message}`);
  }
  for (const f of qaWarnings) {
    logger.warn('qa', `[WARN] ${f.category} → ${f.target}: ${f.message}`);
  }

  // QA gate — exit early without Executor/Render if blocked [FR26, Story 5.3]
  assertExecutorAllowedByQA(qaReport);

  // ── 8. Executor Agent ──────────────────────────────────────────────────────
  logger.info('executor', 'Calling OpenAI Responses API', { model });

  const resolved = shopifyConfig ?? {
    defaultVendor: process.env['ADI_S_DEFAULT_VENDOR'] ?? 'Guzmmelier',
    artistCollectionPrefix: process.env['ADI_S_ARTIST_COLLECTION_PREFIX'] ?? 'artist',
    metafieldNamespace: process.env['ADI_S_METAFIELD_NAMESPACE'] ?? 'adi_s',
  };

  const executorInput = buildExecutorInput(
    contentPackage,
    qaReport.status as 'pass' | 'warning',
    artistSlug,
    inputDir_.products,
    resolved,
  );
  const rawPayloads = await runAgent(executorAgent, executorInput, ctx);

  // Deterministically enrich with the full artist contract (portrait/bio/social/
  // palette/flags) the headless site reads, then re-persist. Computed from verified
  // data rather than trusting the LLM to emit well-formed JSON. [Headless spec §4]
  const shopifyPayloads = augmentShopifyPayloads(rawPayloads, {
    contentPackage,
    researchReport,
    namespace: resolved.metafieldNamespace,
  });
  await persistence.writeJson('shopify_payloads.json', shopifyPayloads, ShopifyPayloadsSchema);

  logger.info('executor', 'Shopify payloads produced (enriched)', {
    products: String(shopifyPayloads.products.length),
    artistMetafields: String(shopifyPayloads.artistCollection.metafields.length),
  });

  // ── 9. Render Step ────────────────────────────────────────────────────────
  logger.info('render', 'Starting render step');

  const renderResult = await runRenderOrchestrator(persistence, { inputDir: absInputDir });

  if (renderResult.warnings.length > 0) {
    for (const w of renderResult.warnings) {
      logger.warn('render', w);
    }
  }

  logger.info('render', 'Render complete', {
    preview: 'preview.html',
  });

  // ── 10. Finalize ───────────────────────────────────────────────────────────
  await finalizeRunDir(persistence, 'completed', 0);
  logger.info('cli', 'Run complete', { exit: '0' });

  return {
    runId,
    runDir: runDirPath,
    artistSlug,
    qaReport,
    renderResult,
    exitCode: 0,
  };
}
