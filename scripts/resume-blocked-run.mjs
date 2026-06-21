/**
 * Resume a run blocked at QA: re-QA → executor → render → finalize.
 * Usage: node --env-file=.env --import tsx scripts/resume-blocked-run.mjs <run-dir> <input-dir>
 */
import { resolve } from 'node:path';
import OpenAI from 'openai';
import { readFile } from 'node:fs/promises';
import { PersistenceClient } from '../src/persistence/client.js';
import { parseInputDir } from '../src/input/parse-input-dir.js';
import { runAgent } from '../src/runner/run-agent.js';
import { qaAgent } from '../src/agents/qa.js';
import { executorAgent } from '../src/agents/executor.js';
import { assertExecutorAllowedByQA } from '../src/pipeline/qa-gate.js';
import { assembleQAInput } from '../src/pipeline/qa-input.js';
import { buildExecutorInput } from '../src/pipeline/build-executor-input.js';
import { augmentShopifyPayloads } from '../src/pipeline/augment-payloads.js';
import { ShopifyPayloadsSchema } from '../src/schemas/shopify.js';
import { ContentPackageSchema } from '../src/schemas/content.js';
import { ResearchReportSchema } from '../src/schemas/research.js';
import { runRenderOrchestrator } from '../src/render/orchestrator.js';
import { loadBrandRules } from '../src/config/brand-rules.js';
import { loadOpenAIEnv } from '../src/config/env.js';
import { Logger } from '../src/logging/logger.js';
import { finalizeRunDir } from '../src/persistence/client.js';

const runDir = resolve(process.argv[2]);
const inputDir = resolve(process.argv[3]);
const env = loadOpenAIEnv();
const logger = new Logger([]);
logger.attachRunDir(runDir);

const parseResult = await parseInputDir(inputDir);
if (!parseResult.ok) throw new Error(parseResult.errors.join('; '));
const { data: inputDir_ } = parseResult;
const { artistSlug } = inputDir_;

const manifest = JSON.parse(await readFile(`${runDir}/manifest.json`, 'utf8'));
const persistence = new PersistenceClient(runDir);
const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });
const ctx = {
  runId: manifest.runId,
  artistSlug,
  openai,
  persistence,
  config: { models: { default: env.ADI_S_MODEL }, outputsRoot: resolve('outputs') },
};

const contentPackage = ContentPackageSchema.parse(
  JSON.parse(await readFile(`${runDir}/content_package.json`, 'utf8')),
);
await persistence.writeJson('content_package.json', contentPackage, ContentPackageSchema);

const researchReport = ResearchReportSchema.parse(
  JSON.parse(await readFile(`${runDir}/research_report.json`, 'utf8')),
);

const brandRules = await loadBrandRules();
logger.info('resume', 'Re-running QA');
const qaInput = assembleQAInput(contentPackage, brandRules, inputDir_.products);
const qaReport = await runAgent(qaAgent, qaInput, ctx);
logger.info('resume', `QA status=${qaReport.status}`, {
  blocks: qaReport.findings.filter((f) => f.severity === 'block').length,
});
assertExecutorAllowedByQA(qaReport);

const resolved = {
  defaultVendor: process.env.ADI_S_DEFAULT_VENDOR ?? 'Guzmmelier',
  artistCollectionPrefix: process.env.ADI_S_ARTIST_COLLECTION_PREFIX ?? 'artist',
  metafieldNamespace: process.env.ADI_S_METAFIELD_NAMESPACE ?? 'adi_s',
};

logger.info('resume', 'Running executor');
const executorInput = buildExecutorInput(
  contentPackage,
  qaReport.status,
  artistSlug,
  inputDir_.products,
  resolved,
);
const rawPayloads = await runAgent(executorAgent, executorInput, ctx);
const shopifyPayloads = augmentShopifyPayloads(rawPayloads, {
  contentPackage,
  researchReport,
  namespace: resolved.metafieldNamespace,
});
await persistence.writeJson('shopify_payloads.json', shopifyPayloads, ShopifyPayloadsSchema);

logger.info('resume', 'Rendering');
await runRenderOrchestrator(persistence, { inputDir });
await finalizeRunDir(persistence, 'completed', 0);
console.log(`\nResume complete: ${runDir}\n`);
