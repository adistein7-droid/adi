import OpenAI from 'openai';
import { randomUUID } from 'node:crypto';
import { readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Logger } from '../logging/logger.js';
import { getRedactionList } from '../config/env.js';
import { runPipeline } from '../pipeline/run-pipeline.js';
import { runEnhance } from '../pipeline/run-enhance.js';
import { pushPayloads } from '../shopify/push-payloads.js';
import { loadBrandRules } from '../config/brand-rules.js';
import { QABlockedError } from '../errors/map-to-exit-code.js';
import type { ShopifyClient } from '../shopify/client.js';

/**
 * In-memory runner for the two AI actions that SPEND TOKENS: `run` (full
 * pipeline) and `enhance`. The dashboard never starts these silently — the UI
 * requires an explicit confirmation. Jobs are tracked in memory and their
 * stdout (already secret-redacted by the Logger) is tee'd into a per-job log
 * so the operator can watch the agents work.
 */

export type JobKind = 'run' | 'enhance' | 'push';
export type JobStatus = 'running' | 'done' | 'error';

export interface Job {
  id: string;
  kind: JobKind;
  label: string;
  status: JobStatus;
  startedAt: string;
  finishedAt: string | null;
  log: string[];
  result: Record<string, unknown> | null;
  error: string | null;
}

const MAX_LOG_LINES = 800;
const jobs = new Map<string, Job>();

// ── stdout tee ───────────────────────────────────────────────────────────────
// While any job runs we mirror process.stdout into the active job sinks without
// suppressing normal terminal output.

type Sink = (text: string) => void;
const sinks = new Set<Sink>();
let originalWrite: typeof process.stdout.write | null = null;

function enableCapture(sink: Sink): void {
  sinks.add(sink);
  if (originalWrite) return;
  originalWrite = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: unknown, ...args: unknown[]): boolean => {
    try {
      const text = typeof chunk === 'string' ? chunk : String(chunk);
      for (const fn of sinks) fn(text);
    } catch {
      /* never let capture break stdout */
    }
    // @ts-expect-error pass-through to the real write signature
    return originalWrite!(chunk, ...args);
  }) as typeof process.stdout.write;
}

function disableCapture(sink: Sink): void {
  sinks.delete(sink);
  if (sinks.size === 0 && originalWrite) {
    process.stdout.write = originalWrite;
    originalWrite = null;
  }
}

function appendLog(job: Job, text: string): void {
  for (const line of text.split('\n')) {
    const trimmed = line.replace(/\r$/, '');
    if (trimmed.length === 0) continue;
    job.log.push(trimmed);
  }
  if (job.log.length > MAX_LOG_LINES) {
    job.log.splice(0, job.log.length - MAX_LOG_LINES);
  }
}

export function getJob(id: string): Job | null {
  return jobs.get(id) ?? null;
}

export function listJobs(): Job[] {
  return [...jobs.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

function createJob(kind: JobKind, label: string): Job {
  const job: Job = {
    id: randomUUID(),
    kind,
    label,
    status: 'running',
    startedAt: new Date().toISOString(),
    finishedAt: null,
    log: [],
    result: null,
    error: null,
  };
  jobs.set(job.id, job);
  return job;
}

async function track(job: Job, work: () => Promise<Record<string, unknown>>): Promise<void> {
  const sink: Sink = (text) => appendLog(job, text);
  enableCapture(sink);
  try {
    appendLog(job, `Started ${job.kind} — ${job.label}`);
    job.result = await work();
    job.status = 'done';
    appendLog(job, `Finished ${job.kind}.`);
  } catch (err) {
    job.status = 'error';
    if (err instanceof QABlockedError) {
      job.error = `QA blocked the run: ${err.message}`;
      job.result = { qaBlocked: true };
    } else {
      job.error = err instanceof Error ? err.message : String(err);
    }
    appendLog(job, `ERROR: ${job.error}`);
  } finally {
    job.finishedAt = new Date().toISOString();
    disableCapture(sink);
  }
}

export interface StartRunJobOptions {
  inputDir: string;
  outputsRoot: string;
  openAIApiKey: string;
  model?: string;
}

export function startRunJob(opts: StartRunJobOptions): Job {
  const job = createJob('run', opts.inputDir);
  void track(job, async () => {
    const logger = new Logger(getRedactionList());
    const result = await runPipeline({
      inputDir: opts.inputDir,
      outputsRoot: opts.outputsRoot,
      openAIApiKey: opts.openAIApiKey,
      model: opts.model,
      logger,
    });
    return {
      runId: result.runId,
      runDir: result.runDir,
      artistSlug: result.artistSlug,
      exitCode: result.exitCode,
      qaReport: result.qaReport ? { passed: result.exitCode === 0 } : null,
    };
  });
  return job;
}

export interface StartEnhanceJobOptions {
  client: ShopifyClient;
  openAIApiKey: string;
  model: string;
  outputsRoot: string;
  collectionHandle: string | null;
  apply: boolean;
}

export function startEnhanceJob(opts: StartEnhanceJobOptions): Job {
  const label = `${opts.collectionHandle ?? 'all products'} (${opts.apply ? 'apply' : 'preview'})`;
  const job = createJob('enhance', label);
  void track(job, async () => {
    const logger = new Logger(getRedactionList());
    const brandRules = await loadBrandRules();
    const openai = new OpenAI({ apiKey: opts.openAIApiKey });
    const result = await runEnhance({
      client: opts.client,
      openai,
      model: opts.model,
      brandRules,
      logger,
      collectionHandle: opts.collectionHandle,
      artistFounderNotes: null,
      apply: opts.apply,
      outputsRoot: opts.outputsRoot,
    });
    return {
      products: result.items.length,
      applied: opts.apply ? result.appliedCount : 0,
      reviewPath: result.reviewPath,
      apply: opts.apply,
    };
  });
  return job;
}

export interface StartPushJobOptions {
  client: ShopifyClient;
  runDir: string;
  inputDir?: string;
}

/**
 * Push a completed run's drafts to Shopify. This writes products but spends NO
 * AI tokens — it only calls the Shopify Admin API. Idempotent via push_log.json.
 */
export function startPushJob(opts: StartPushJobOptions): Job {
  const job = createJob('push', opts.runDir);
  void track(job, async () => {
    const logger = new Logger(getRedactionList());
    const absRunDir = resolve(opts.runDir);
    let inputDir = opts.inputDir;
    if (!inputDir) {
      const parts = absRunDir.replace(/\\/g, '/').split('/');
      const idx = parts.findIndex((p) => p.startsWith('run_'));
      const slug = idx > 0 ? parts[idx - 1] : 'unknown';
      inputDir = resolve('inputs/' + slug);
    }
    const result = await pushPayloads({ runDir: absRunDir, inputDir, client: opts.client, logger });
    return {
      succeeded: result.succeeded,
      skipped: result.skipped,
      failed: result.failed,
      failedSlugs: result.failedSlugs,
    };
  });
  return job;
}

/**
 * Lists artist input folders under `inputs/` (excluding site/jun) so the AI
 * panel can offer them as run targets.
 */
export async function listInputArtists(inputsRoot = 'inputs'): Promise<string[]> {
  let entries: string[];
  try {
    entries = await readdir(inputsRoot);
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const entry of entries) {
    if (entry.startsWith('_') || entry === 'site' || entry === 'jun') continue;
    try {
      if ((await stat(join(inputsRoot, entry))).isDirectory()) out.push(entry);
    } catch {
      /* skip */
    }
  }
  return out.sort();
}
