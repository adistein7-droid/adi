import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import { EnhanceOutputSchema, type EnhanceInput, type EnhanceOutput } from '../schemas/enhance.js';
import { loadPrompt } from '../runner/prompts.js';
import { stripNulls } from '../runner/strip-nulls.js';
import type { BrandRules } from '../schemas/brand-rules.js';
import type { ShopifyClient } from '../shopify/client.js';
import type { Logger } from '../logging/logger.js';

// ---------------------------------------------------------------------------
// Enhance one product via the Responses API (no per-run persistence — the
// enhance flow operates store-wide, not inside a per-artist run directory).
// ---------------------------------------------------------------------------

async function enhanceOne(
  openai: Pick<OpenAI, 'responses'>,
  model: string,
  input: EnhanceInput,
): Promise<EnhanceOutput> {
  const prompt = await loadPrompt('prompts/enhance.md', input as unknown as Record<string, unknown>);
  const rsp = await openai.responses.parse({
    model,
    input: prompt,
    text: { format: zodTextFormat(EnhanceOutputSchema, 'enhanced_listing') },
  });
  if (rsp.output_parsed == null) {
    throw new Error('Enhance agent returned no parsed output');
  }
  return stripNulls(rsp.output_parsed) as EnhanceOutput;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface RunEnhanceOptions {
  client: ShopifyClient;
  openai: Pick<OpenAI, 'responses'>;
  model: string;
  brandRules: BrandRules;
  logger: Logger;
  /** Limit to one collection handle; null/undefined = all products in the store. */
  collectionHandle?: string | null;
  /** Verified artist background from `artist.yaml` founder notes (optional). */
  artistFounderNotes?: string | null;
  /** When false (default), preview only — nothing is written to Shopify. */
  apply: boolean;
  /** Root for the review markdown file (e.g. resolved outputs dir). */
  outputsRoot: string;
}

export interface EnhanceItem {
  id: string;
  status: string;
  before: { title: string; description: string };
  after: { title: string; description: string; seo: EnhanceOutput['seo'] };
  applied: boolean;
}

export interface RunEnhanceResult {
  items: EnhanceItem[];
  reviewPath: string;
  appliedCount: number;
}

/**
 * Improve existing Shopify listings in the artist's voice. Preview-first:
 * by default it only generates and writes a review file; with `apply: true`
 * it updates each product (title/description/SEO) and backs up the original
 * description to `adi_s.original_body` the first time. [Headless spec §7]
 */
export async function runEnhance(opts: RunEnhanceOptions): Promise<RunEnhanceResult> {
  const { client, openai, model, brandRules, logger, collectionHandle, artistFounderNotes, apply, outputsRoot } =
    opts;

  const products = collectionHandle
    ? await client.listProductsInCollection(collectionHandle)
    : await client.listAllProducts();

  logger.info('enhance', `Found ${products.length} product(s) to review`, {
    scope: collectionHandle ?? 'all',
    apply: String(apply),
  });

  if (apply) {
    // Ensure the backup metafield definition exists before we write to it.
    await client.ensureMetafieldDefinitions([
      {
        namespace: 'adi_s',
        key: 'original_body',
        type: 'multi_line_text_field',
        name: 'Original Body (pre-AI backup)',
        ownerType: 'PRODUCT',
      },
    ]);
  }

  const items: EnhanceItem[] = [];
  let appliedCount = 0;

  for (const p of products) {
    const founderBlock =
      artistFounderNotes != null && artistFounderNotes.trim() !== ''
        ? `## Verified artist background (context only — do not invent product-specific facts from this)\n\n${artistFounderNotes.trim()}\n`
        : '';

    const input: EnhanceInput = {
      artistName: p.artistName ?? p.vendor ?? 'the artist',
      brandVoice: brandRules.voicePrinciples,
      artistFounderNotes: founderBlock,
      product: {
        title: p.title,
        currentDescription: p.descriptionHtml,
        medium: p.medium,
        dimensions: p.dimensions,
        editionInfo: p.editionInfo,
        purchaseMode: p.purchaseMode,
        price: p.price,
      },
    };

    logger.info('enhance', `Enhancing: ${p.title}`);
    const out = await enhanceOne(openai, model, input);

    let applied = false;
    if (apply) {
      await client.updateProductListing(p.id, {
        title: out.title,
        descriptionHtml: out.description,
        seo: { metaTitle: out.seo.metaTitle, metaDescription: out.seo.metaDescription },
        tags: out.seo.tags,
        // Only back up the very first original — never clobber an existing backup.
        originalBodyHtml: p.hasOriginalBackup ? null : p.descriptionHtml,
      });
      applied = true;
      appliedCount++;
      logger.info('enhance', `Applied update: ${p.title}`);
    }

    items.push({
      id: p.id,
      status: p.status,
      before: { title: p.title, description: p.descriptionHtml },
      after: { title: out.title, description: out.description, seo: out.seo },
      applied,
    });
  }

  const reviewPath = await writeReview(outputsRoot, items, {
    scope: collectionHandle ?? 'all',
    apply,
  });
  logger.info('enhance', 'Review written', { path: reviewPath, applied: String(appliedCount) });

  return { items, reviewPath, appliedCount };
}

// ---------------------------------------------------------------------------
// Review file
// ---------------------------------------------------------------------------

async function writeReview(
  outputsRoot: string,
  items: EnhanceItem[],
  meta: { scope: string; apply: boolean },
): Promise<string> {
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = join(outputsRoot, '_enhance');
  await mkdir(dir, { recursive: true });
  const path = join(dir, `enhance_${ts}.md`);

  const blocks = items.map((it, i) => {
    return `## ${i + 1}. ${it.before.title}

- **Product:** \`${it.id}\` (${it.status})
- **Applied:** ${it.applied ? 'yes' : 'no (preview)'}

**Before — title:** ${it.before.title}

**After — title:** ${it.after.title}

**Before — description:**

${it.before.description || '_(empty)_'}

**After — description:**

${it.after.description}

**SEO:** \`${it.after.seo.metaTitle}\` / ${it.after.seo.metaDescription}
**Tags:** ${it.after.seo.tags.join(', ')}
`;
  });

  const header = `# adi_s enhance review

**Scope:** ${meta.scope}  
**Mode:** ${meta.apply ? 'APPLIED to Shopify' : 'PREVIEW ONLY (no changes written)'}  
**Products:** ${items.length}

> Review the before/after below. To apply a preview, re-run with \`--apply\`.

---

`;

  await writeFile(path, header + blocks.join('\n---\n\n'), 'utf8');
  return path;
}
