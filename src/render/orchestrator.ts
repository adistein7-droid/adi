import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { randomBytes } from 'node:crypto';
import type { ShopifyPayloads } from '../schemas/shopify.js';
import type { PersistenceClient } from '../persistence/client.js';
import { render } from './render.js';
import { ShopifyPayloadsSchema } from '../schemas/shopify.js';
import { ContentPackageSchema } from '../schemas/content.js';

export interface RunRenderOptions {
  /** Artist input directory (contains product image files). */
  inputDir: string;
}

export interface RunRenderResult {
  renderId: string;
  warnings: string[];
}

/**
 * Render step: read persisted payloads + copy, embed product images, write preview.html.
 */
export async function runRenderOrchestrator(
  persistence: PersistenceClient,
  opts: RunRenderOptions,
): Promise<RunRenderResult> {
  const warnings: string[] = [];

  const [shopifyPayloads, contentPackage] = await Promise.all([
    persistence.readJson('shopify_payloads.json', ShopifyPayloadsSchema),
    persistence.readJson('content_package.json', ContentPackageSchema),
  ]);

  const productImageDataUris = await encodeProductImages(
    shopifyPayloads,
    opts.inputDir,
    warnings,
  );

  const output = render({
    shopifyPayloads,
    factSources: contentPackage.factSources,
    productImageDataUris,
    generatedCopy: contentPackage.generatedCopy,
  });

  await persistence.writeText('preview.html', output.previewHtml);

  const renderId = generateRenderId();
  await persistence.updateManifest((m) => ({
    ...m,
    renders: [
      ...m.renders,
      {
        renderId,
        createdAt: new Date().toISOString(),
        designMoodOverride: null,
        imageryOverride: null,
      },
    ],
  }));

  return { renderId, warnings };
}

/** Standalone render for `adi_s render <run-dir>` — writes to renders/<render_id>/. */
export async function runStandaloneRender(
  runDirPersistence: PersistenceClient,
  opts: RunRenderOptions,
): Promise<RunRenderResult> {
  const warnings: string[] = [];

  const [shopifyPayloads, contentPackage] = await Promise.all([
    runDirPersistence.readJson('shopify_payloads.json', ShopifyPayloadsSchema),
    runDirPersistence.readJson('content_package.json', ContentPackageSchema),
  ]);

  const productImageDataUris = await encodeProductImages(
    shopifyPayloads,
    opts.inputDir,
    warnings,
  );

  const output = render({
    shopifyPayloads,
    factSources: contentPackage.factSources,
    productImageDataUris,
    generatedCopy: contentPackage.generatedCopy,
  });

  const renderId = generateRenderId();
  await runDirPersistence.writeText(`renders/${renderId}/preview.html`, output.previewHtml);
  await runDirPersistence.writeText(
    `renders/${renderId}/render_meta.json`,
    JSON.stringify({ renderId, createdAt: new Date().toISOString() }, null, 2),
  );

  await runDirPersistence.updateManifest((m) => ({
    ...m,
    renders: [
      ...m.renders,
      {
        renderId,
        createdAt: new Date().toISOString(),
        designMoodOverride: null,
        imageryOverride: null,
      },
    ],
  }));

  return { renderId, warnings };
}

async function encodeProductImages(
  payloads: ShopifyPayloads,
  inputDir: string,
  warnings: string[],
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  const seen = new Set<string>();

  for (const product of payloads.products) {
    const heroImage = product.images.find((img) => img.order === 0) ?? product.images[0];
    if (!heroImage) continue;
    const filename = heroImage.filename;
    if (seen.has(filename)) continue;
    seen.add(filename);

    const fullPath = join(inputDir, filename);
    try {
      const bytes = await readFile(fullPath);
      const ext = extname(filename).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      result[filename] = `data:${mime};base64,${bytes.toString('base64')}`;
    } catch (e) {
      warnings.push(
        `Could not read product image ${filename}: ${e instanceof Error ? e.message : String(e)} — placeholder used`,
      );
    }
  }

  return result;
}

function generateRenderId(): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, '');
  const time = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const rand = randomBytes(2).toString('hex');
  return `render_${date}_${time}_${rand}`;
}
