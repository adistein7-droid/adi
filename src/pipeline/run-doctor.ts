import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { ShopifyClient } from '../shopify/client.js';

export type DoctorLevel = 'ok' | 'warn' | 'fail';
export type DoctorOverall = 'green' | 'yellow' | 'red';

export interface DoctorCheck {
  id: string;
  level: DoctorLevel;
  message: string;
}

export interface DoctorResult {
  checks: DoctorCheck[];
  overall: DoctorOverall;
}

export interface RunDoctorOptions {
  client: ShopifyClient | null;
  hasShopifyEnv: boolean;
  hasOpenAIEnv: boolean;
  outputsRoot: string;
  /** Primary artist collection to report (default itzik-mevorah). */
  artistCollectionHandle?: string;
}

function overallFromChecks(checks: DoctorCheck[]): DoctorOverall {
  if (checks.some((c) => c.level === 'fail')) return 'red';
  if (checks.some((c) => c.level === 'warn')) return 'yellow';
  return 'green';
}

/** Find the newest run directory under outputs/<artist>/run_* */
export async function findNewestRunDir(outputsRoot: string): Promise<string | null> {
  let newest: { path: string; mtime: number } | null = null;
  let artists: string[];
  try {
    artists = await readdir(outputsRoot);
  } catch {
    return null;
  }
  for (const artist of artists) {
    if (artist.startsWith('_')) continue;
    const artistDir = join(outputsRoot, artist);
    let entries: string[];
    try {
      const st = await stat(artistDir);
      if (!st.isDirectory()) continue;
      entries = await readdir(artistDir);
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.startsWith('run_')) continue;
      const runPath = join(artistDir, entry);
      try {
        const st = await stat(runPath);
        if (!st.isDirectory()) continue;
        if (newest == null || st.mtimeMs > newest.mtime) {
          newest = { path: runPath, mtime: st.mtimeMs };
        }
      } catch {
        continue;
      }
    }
  }
  return newest?.path ?? null;
}

/** Find newest enhance review markdown. */
export async function findNewestEnhanceReview(outputsRoot: string): Promise<string | null> {
  const dir = join(outputsRoot, '_enhance');
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return null;
  }
  let newest: { path: string; mtime: number } | null = null;
  for (const entry of entries) {
    if (!entry.startsWith('enhance_') || !entry.endsWith('.md')) continue;
    const p = join(dir, entry);
    try {
      const st = await stat(p);
      if (newest == null || st.mtimeMs > newest.mtime) {
        newest = { path: p, mtime: st.mtimeMs };
      }
    } catch {
      continue;
    }
  }
  return newest?.path ?? null;
}

function formatAge(ms: number): string {
  const days = Math.floor(ms / (24 * 60 * 60 * 1000));
  if (days === 0) return 'today';
  if (days === 1) return '1 day ago';
  return `${days} days ago`;
}

/**
 * Operator health check — env, local outputs, optional Shopify store summary.
 * Epic 12.1 / Correct Course handoff.
 */
export async function runDoctor(opts: RunDoctorOptions): Promise<DoctorResult> {
  const checks: DoctorCheck[] = [];
  const collectionHandle = opts.artistCollectionHandle ?? 'itzik-mevorah';

  if (opts.hasShopifyEnv) {
    checks.push({ id: 'env-shopify', level: 'ok', message: 'Shopify credentials found in .env' });
  } else {
    checks.push({
      id: 'env-shopify',
      level: 'fail',
      message: 'Missing SHOPIFY_STORE_DOMAIN or SHOPIFY_ADMIN_API_ACCESS_TOKEN in .env',
    });
  }

  if (opts.hasOpenAIEnv) {
    checks.push({ id: 'env-openai', level: 'ok', message: 'OpenAI credentials found (run/enhance available)' });
  } else {
    checks.push({
      id: 'env-openai',
      level: 'warn',
      message: 'OpenAI not configured — validate works; run/enhance need OPENAI_API_KEY',
    });
  }

  const newestRun = await findNewestRunDir(opts.outputsRoot);
  if (newestRun) {
    const st = await stat(newestRun);
    const age = Date.now() - st.mtimeMs;
    checks.push({
      id: 'local-run',
      level: age > 30 * 24 * 60 * 60 * 1000 ? 'warn' : 'ok',
      message: `Latest pipeline run: ${newestRun} (${formatAge(age)})`,
    });
  } else {
    checks.push({
      id: 'local-run',
      level: 'warn',
      message: 'No pipeline run found under outputs/ — run adi_s run when adding a new artist',
    });
  }

  const newestEnhance = await findNewestEnhanceReview(opts.outputsRoot);
  if (newestEnhance) {
    const st = await stat(newestEnhance);
    const age = Date.now() - st.mtimeMs;
    checks.push({
      id: 'local-enhance',
      level: 'ok',
      message: `Latest enhance review: ${newestEnhance} (${formatAge(age)})`,
    });
  }

  if (opts.client != null) {
    try {
      const products = await opts.client.listAllProducts();
      const active = products.filter((p) => p.status === 'ACTIVE').length;
      const draft = products.filter((p) => p.status === 'DRAFT').length;
      checks.push({
        id: 'shopify-products',
        level: 'ok',
        message: `Shopify products: ${products.length} total (${active} active, ${draft} draft)`,
      });
      if (draft > 0) {
        checks.push({
          id: 'shopify-drafts',
          level: 'warn',
          message: `${draft} product(s) still DRAFT — publish in Shopify Admin for the live site to show them`,
        });
      }
      const inArtist = await opts.client.listProductsInCollection(collectionHandle);
      checks.push({
        id: 'shopify-artist-collection',
        level: inArtist.length === 0 ? 'warn' : 'ok',
        message: `Collection "${collectionHandle}": ${inArtist.length} product(s)`,
      });
      if (active > 0) {
        try {
          const cov = await opts.client.getHeadlessCoverage();
          if (!cov.headlessFound) {
            checks.push({
              id: 'headless-publication',
              level: 'warn',
              message:
                'No "Guzmmelier Headless" publication found — create the Headless channel in Shopify so the site can read the catalog',
            });
          } else if (cov.activeNotPublished > 0 || cov.collectionsNotPublished > 0) {
            checks.push({
              id: 'headless-coverage',
              level: 'warn',
              message: `Epic 10: ${cov.activeNotPublished} active product(s) + ${cov.collectionsNotPublished} collection(s) not yet on Guzmmelier Headless — publish them, then verify the staging site (see docs/headless-shopify-architecture.md)`,
            });
          } else {
            checks.push({
              id: 'headless-coverage',
              level: 'ok',
              message: `Guzmmelier Headless: all ${cov.activeProducts} active product(s) + ${cov.totalCollections} collection(s) published — verify staging site shows them`,
            });
          }
        } catch (covErr) {
          checks.push({
            id: 'headless-coverage',
            level: 'warn',
            message: `Could not read Headless publication coverage: ${covErr instanceof Error ? covErr.message : String(covErr)}`,
          });
        }
      }
    } catch (err) {
      checks.push({
        id: 'shopify-connection',
        level: 'fail',
        message: `Shopify connection failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  } else if (opts.hasShopifyEnv) {
    checks.push({
      id: 'shopify-connection',
      level: 'fail',
      message: 'Shopify client could not be initialized',
    });
  }

  return { checks, overall: overallFromChecks(checks) };
}

export function formatDoctorReport(result: DoctorResult): string {
  const icon = { ok: '✓', warn: '!', fail: '✗' };
  const label = { green: 'GREEN', yellow: 'YELLOW', red: 'RED' };
  const lines = [
    '',
    `[adi_s] doctor — overall: ${label[result.overall]}`,
    '',
    ...result.checks.map((c) => `  ${icon[c.level]} ${c.message}`),
    '',
  ];
  if (result.overall === 'green') {
    lines.push('  Store and tooling look healthy. Next: confirm live site shows published products.');
  } else if (result.overall === 'yellow') {
    lines.push('  Action suggested — review warnings above (often publish drafts or finish Epic 10).');
  } else {
    lines.push('  Fix failures above before relying on the store or running push/enhance.');
  }
  lines.push('');
  return lines.join('\n');
}
