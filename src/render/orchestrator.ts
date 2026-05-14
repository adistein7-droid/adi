import { readFile, readdir } from 'node:fs/promises';
import { join, extname, basename } from 'node:path';
import { randomBytes } from 'node:crypto';
import type { ShopifyPayloads } from '../schemas/shopify.js';
import type { ResearchReport } from '../schemas/research.js';
import type { PersistenceClient } from '../persistence/client.js';
import { selectImagery, type DesignLanguageImage } from './select-imagery.js';
import { render, type FetchedReferenceImage } from './render.js';
import { ShopifyPayloadsSchema } from '../schemas/shopify.js';
import { ResearchReportSchema } from '../schemas/research.js';
import { ContentPackageSchema } from '../schemas/content.js';
import { loadBrandRules } from '../config/brand-rules.js';

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface RunRenderOptions {
  /**
   * Artist input directory (contains product image files).
   * Used to resolve `product.images[].filename` paths for base64 encoding.
   */
  inputDir: string;
  /** Passed to render() — overrides pageMood text in lovable_prompt.md. */
  designMoodOverride?: string;
  /**
   * When set, scans this local directory for image files instead of fetching
   * candidates from Research Agent's designLanguageImagery. [Decision 5 #11]
   */
  imagerySourceDir?: string;
}

export interface RunRenderResult {
  renderId: string;
  referenceImageCount: number;
  warnings: string[];
}

/**
 * Orchestrate the full render step:
 *   1. Read shopify_payloads.json, research_report.json, content_package.json from run dir.
 *   2. Load brand rules.
 *   3. Select and fetch reference imagery (or scan imagerySourceDir if override supplied).
 *   4. Base64-encode product hero images from inputDir.
 *   5. Call pure render() function.
 *   6. Write preview.html, lovable_prompt.md, lovable_references/ via PersistenceClient.
 *   7. Update manifest.json renders[] entry.
 *
 * All image fetch failures degrade gracefully — never blocks output. [AR31, Decision 5 #12]
 * [FR29–FR31, Decision 5]
 */
export async function runRenderOrchestrator(
  persistence: PersistenceClient,
  opts: RunRenderOptions,
): Promise<RunRenderResult> {
  const warnings: string[] = [];

  // 1. Read persisted artifacts
  const [shopifyPayloads, researchReport, contentPackage, brandRules] = await Promise.all([
    persistence.readJson('shopify_payloads.json', ShopifyPayloadsSchema),
    persistence.readJson('research_report.json', ResearchReportSchema),
    persistence.readJson('content_package.json', ContentPackageSchema),
    loadBrandRules(),
  ]);

  // 2. Select and fetch reference imagery
  const { fetchedImages, fetchWarnings } = opts.imagerySourceDir
    ? await loadImagesFromLocalDir(opts.imagerySourceDir)
    : await fetchReferenceImages(researchReport, warnings);

  warnings.push(...fetchWarnings);

  // 3. Base64-encode product hero images
  const productImageDataUris = await encodeProductImages(
    shopifyPayloads,
    opts.inputDir,
    warnings,
  );

  // 4. Call pure render()
  const output = render({
    shopifyPayloads,
    factSources: contentPackage.factSources,
    brandRules,
    productImageDataUris,
    referenceImages: fetchedImages,
    generatedCopy: contentPackage.generatedCopy,
    designMoodOverride: opts.designMoodOverride,
  });

  // 5. Write artifacts via PersistenceClient
  await persistence.writeText('preview.html', output.previewHtml);
  await persistence.writeText('lovable_prompt.md', output.lovablePromptMd);

  for (const ref of output.referenceImageFiles) {
    await persistence.writeBinary(`lovable_references/${ref.filename}`, ref.bytes);
  }

  // 6. Record render in manifest
  const renderId = generateRenderId();
  await persistence.updateManifest((m) => ({
    ...m,
    renders: [
      ...m.renders,
      {
        renderId,
        createdAt: new Date().toISOString(),
        designMoodOverride: opts.designMoodOverride ?? null,
        imageryOverride: opts.imagerySourceDir ?? null,
      },
    ],
  }));

  return {
    renderId,
    referenceImageCount: fetchedImages.length,
    warnings,
  };
}

/**
 * Standalone render orchestrator for `adi_s render <run-dir>`.
 * Outputs go to `renders/<render_id>/` subdir — original run dir artifacts untouched.
 * [Decision 5 #10, FR32, AR13]
 */
export async function runStandaloneRender(
  runDirPersistence: PersistenceClient,
  opts: RunRenderOptions,
): Promise<RunRenderResult> {
  const warnings: string[] = [];

  const [shopifyPayloads, researchReport, contentPackage, brandRules] = await Promise.all([
    runDirPersistence.readJson('shopify_payloads.json', ShopifyPayloadsSchema),
    runDirPersistence.readJson('research_report.json', ResearchReportSchema),
    runDirPersistence.readJson('content_package.json', ContentPackageSchema),
    loadBrandRules(),
  ]);

  const { fetchedImages, fetchWarnings } = opts.imagerySourceDir
    ? await loadImagesFromLocalDir(opts.imagerySourceDir)
    : await fetchReferenceImages(researchReport, warnings);

  warnings.push(...fetchWarnings);

  const productImageDataUris = await encodeProductImages(
    shopifyPayloads,
    opts.inputDir,
    warnings,
  );

  const output = render({
    shopifyPayloads,
    factSources: contentPackage.factSources,
    brandRules,
    productImageDataUris,
    referenceImages: fetchedImages,
    generatedCopy: contentPackage.generatedCopy,
    designMoodOverride: opts.designMoodOverride,
  });

  // Write to renders/<render_id>/ subdir
  const renderId = generateRenderId();
  await runDirPersistence.writeText(`renders/${renderId}/preview.html`, output.previewHtml);
  await runDirPersistence.writeText(
    `renders/${renderId}/lovable_prompt.md`,
    output.lovablePromptMd,
  );
  for (const ref of output.referenceImageFiles) {
    await runDirPersistence.writeBinary(
      `renders/${renderId}/lovable_references/${ref.filename}`,
      ref.bytes,
    );
  }

  // render_meta.json records the override context [Final Run Directory Layout]
  await runDirPersistence.writeText(
    `renders/${renderId}/render_meta.json`,
    JSON.stringify(
      {
        renderId,
        createdAt: new Date().toISOString(),
        designMoodOverride: opts.designMoodOverride ?? null,
        imageryOverride: opts.imagerySourceDir ?? null,
      },
      null,
      2,
    ),
  );

  // Update manifest renders[] on the parent run dir
  await runDirPersistence.updateManifest((m) => ({
    ...m,
    renders: [
      ...m.renders,
      {
        renderId,
        createdAt: new Date().toISOString(),
        designMoodOverride: opts.designMoodOverride ?? null,
        imageryOverride: opts.imagerySourceDir ?? null,
      },
    ],
  }));

  return { renderId, referenceImageCount: fetchedImages.length, warnings };
}

// ---------------------------------------------------------------------------
// Image fetching
// ---------------------------------------------------------------------------

const FETCH_TIMEOUT_MS = 10_000;
const MIN_DIMENSION_PX = 800;

const ACCEPTED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

async function fetchReferenceImages(
  researchReport: ResearchReport,
  warnings: string[],
): Promise<{ fetchedImages: FetchedReferenceImage[]; fetchWarnings: string[] }> {
  const fetchWarnings: string[] = [];
  const candidates = researchReport.inferredAnalysis.designLanguageImagery ?? [];
  const selected = selectImagery(candidates);

  if (selected.length === 0) {
    fetchWarnings.push('No design-language imagery candidates in research report — text-only Lovable prompt');
    return { fetchedImages: [], fetchWarnings };
  }

  const fetchedImages: FetchedReferenceImage[] = [];
  let ordinal = 0;

  for (const candidate of selected) {
    const result = await tryCandidateFetch(candidate, ordinal);
    if (result.ok) {
      fetchedImages.push(result.image);
      ordinal++;
    } else {
      fetchWarnings.push(`Skipped ${candidate.url}: ${result.reason}`);
      // Try next-ranked candidates if we skipped one from the pass-1 selection
    }
  }

  warnings.push(...fetchWarnings);
  return { fetchedImages, fetchWarnings };
}

interface FetchSuccess {
  ok: true;
  image: FetchedReferenceImage;
}
interface FetchFailure {
  ok: false;
  reason: string;
}

async function tryCandidateFetch(
  candidate: DesignLanguageImage,
  ordinal: number,
): Promise<FetchSuccess | FetchFailure> {
  let response: Response;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      response = await fetch(candidate.url, { signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }
  } catch (e) {
    return { ok: false, reason: `fetch error: ${e instanceof Error ? e.message : String(e)}` };
  }

  if (!response.ok) {
    return { ok: false, reason: `HTTP ${response.status}` };
  }

  const contentType = (response.headers.get('content-type') ?? '').split(';')[0].trim();
  const ext = ACCEPTED_MIME_TYPES[contentType];
  if (!ext) {
    return { ok: false, reason: `unsupported Content-Type: ${contentType}` };
  }

  let bytes: Buffer;
  try {
    const arrayBuffer = await response.arrayBuffer();
    bytes = Buffer.from(arrayBuffer);
  } catch (e) {
    return { ok: false, reason: `body read error: ${e instanceof Error ? e.message : String(e)}` };
  }

  // Validate magic bytes [Decision 5, Implementer BP #5]
  if (!validateMagicBytes(bytes, contentType)) {
    return { ok: false, reason: 'magic byte mismatch (possible hotlink redirect)' };
  }

  // Validate dimensions (PNG and JPEG only; WebP passes without size check)
  if (contentType !== 'image/webp') {
    const dims = readImageDimensions(bytes);
    if (dims != null) {
      const longEdge = Math.max(dims.width, dims.height);
      if (longEdge < MIN_DIMENSION_PX) {
        return {
          ok: false,
          reason: `image too small (${dims.width}×${dims.height}px, minimum long edge ${MIN_DIMENSION_PX}px)`,
        };
      }
    }
  }

  const filename = `${ordinal}_${candidate.type}${ext}`;
  return {
    ok: true,
    image: {
      filename,
      bytes,
      sourceDescription: candidate.sourceDescription,
      citation: candidate.citation,
      originalUrl: candidate.url,
    },
  };
}

/** Load images from a local directory (--imagery-source override). [Decision 5 #6, #11] */
async function loadImagesFromLocalDir(
  dir: string,
): Promise<{ fetchedImages: FetchedReferenceImage[]; fetchWarnings: string[] }> {
  const fetchWarnings: string[] = [];
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    fetchWarnings.push(`Cannot read imagery-source dir ${dir} — text-only Lovable prompt`);
    return { fetchedImages: [], fetchWarnings };
  }

  const imageExts = new Set(['.jpg', '.jpeg', '.png', '.webp']);
  const imageFiles = entries
    .filter((f) => imageExts.has(extname(f).toLowerCase()))
    .sort()
    .slice(0, 3);

  if (imageFiles.length === 0) {
    fetchWarnings.push(`No images found in imagery-source dir ${dir} — text-only Lovable prompt`);
    return { fetchedImages: [], fetchWarnings };
  }

  const fetchedImages: FetchedReferenceImage[] = [];
  for (let i = 0; i < imageFiles.length; i++) {
    const file = imageFiles[i];
    const filePath = join(dir, file);
    try {
      const bytes = await readFile(filePath);
      const ext = extname(file).toLowerCase().replace('.jpeg', '.jpg');
      const filename = `${i}_override${ext}`;
      fetchedImages.push({
        filename,
        bytes: Buffer.from(bytes),
        sourceDescription: basename(file),
        citation: `local: ${filePath}`,
        originalUrl: filePath,
      });
    } catch (e) {
      fetchWarnings.push(
        `Could not read ${filePath}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  return { fetchedImages, fetchWarnings };
}

// ---------------------------------------------------------------------------
// Product image encoding
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Image validation helpers
// ---------------------------------------------------------------------------

function validateMagicBytes(bytes: Buffer, mime: string): boolean {
  if (bytes.length < 4) return false;
  switch (mime) {
    case 'image/png':
      return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    case 'image/jpeg':
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case 'image/webp':
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 && // R
        bytes[1] === 0x49 && // I
        bytes[2] === 0x46 && // F
        bytes[3] === 0x46 && // F
        bytes[8] === 0x57 && // W
        bytes[9] === 0x45 && // E
        bytes[10] === 0x42 && // B
        bytes[11] === 0x50 // P
      );
    default:
      return false;
  }
}

/**
 * Parse image dimensions from PNG or JPEG headers.
 * PNG: width/height at bytes 16-23 (IHDR chunk, big-endian uint32).
 * JPEG: scan for SOF0/SOF1/SOF2 markers.
 */
function readImageDimensions(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    // PNG: IHDR starts at offset 8; width at 16, height at 20
    return {
      width: bytes.readUInt32BE(16),
      height: bytes.readUInt32BE(20),
    };
  }

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    // JPEG: scan markers
    let i = 2;
    while (i < bytes.length - 8) {
      if (bytes[i] !== 0xff) break;
      const marker = bytes[i + 1];
      // SOF0–SOF3 (0xC0–0xC3) contain image dimensions
      if (marker >= 0xc0 && marker <= 0xc3) {
        return {
          height: bytes.readUInt16BE(i + 5),
          width: bytes.readUInt16BE(i + 7),
        };
      }
      if (i + 3 >= bytes.length) break;
      const segLen = bytes.readUInt16BE(i + 2);
      i += 2 + segLen;
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function generateRenderId(): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, '');
  const time = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const rand = randomBytes(2).toString('hex');
  return `render_${date}_${time}_${rand}`;
}
