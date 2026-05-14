import { readFile, readdir, access } from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import { join, basename, extname } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { ArtistYamlSchema, InputDirectorySchema, type InputDirectory } from '../schemas/input.js';
import type { ValidationIssue } from '../errors/map-to-exit-code.js';

/** Supported image extensions for product images. [Decision 2 #9, FR5] */
const SUPPORTED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

/** Optional collection image filenames to look for. */
const COLLECTION_IMAGE_NAMES = ['collection_image.jpg', 'collection_image.png', 'collection_image.webp'];

export type ParseInputResult =
  | { ok: true; data: InputDirectory }
  | { ok: false; errors: ValidationIssue[] };

/**
 * Parses and validates a structured artist input directory.
 *
 * Expected structure:
 * ```
 * <artist-slug>/
 *   artist.yaml                  # artist metadata + product list
 *   products/
 *     <product-slug>/            # one folder per product
 *       01_hero.jpg              # images sorted alphabetically → order
 *       02_detail.jpg
 *   collection_image.jpg         # optional
 * ```
 *
 * Returns a discriminated-union result — never throws for validation errors.
 * [FR1–FR6, Story 2.1, Story 2.2]
 */
export async function parseInputDir(inputDirPath: string): Promise<ParseInputResult> {
  const errors: ValidationIssue[] = [];

  // ── 1. Verify input directory exists and is readable ──────────────────────
  try {
    await access(inputDirPath, fsConstants.R_OK);
  } catch {
    return {
      ok: false,
      errors: [{ path: inputDirPath, message: 'Input directory does not exist or is not readable' }],
    };
  }

  const artistSlug = basename(inputDirPath);

  // ── 2. Read and validate artist.yaml ──────────────────────────────────────
  const artistYamlPath = join(inputDirPath, 'artist.yaml');
  let rawYaml: unknown;

  try {
    const content = await readFile(artistYamlPath, 'utf8');
    rawYaml = parseYaml(content);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      errors: [{ path: 'artist.yaml', message: `Cannot read artist.yaml: ${msg}` }],
    };
  }

  const yamlResult = ArtistYamlSchema.safeParse(rawYaml);
  if (!yamlResult.success) {
    for (const issue of yamlResult.error.issues) {
      errors.push({
        path: `artist.yaml → ${issue.path.join('.')}`,
        message: issue.message,
      });
    }
    return { ok: false, errors };
  }

  const artistYaml = yamlResult.data;

  // ── 3. Check products/ directory exists ───────────────────────────────────
  const productsDirPath = join(inputDirPath, 'products');
  try {
    await access(productsDirPath, fsConstants.R_OK);
  } catch {
    errors.push({ path: 'products/', message: 'products/ directory is missing or not readable' });
    return { ok: false, errors };
  }

  // ── 4. For each product in YAML, validate its image folder ────────────────
  const productInputs = [];

  for (const yamlProduct of artistYaml.products) {
    const productDir = join(productsDirPath, yamlProduct.productSlug);

    let dirEntries: string[];
    try {
      await access(productDir, fsConstants.R_OK);
      dirEntries = await readdir(productDir);
    } catch {
      errors.push({
        path: `products/${yamlProduct.productSlug}/`,
        message: `Product folder missing: products/${yamlProduct.productSlug}/`,
      });
      continue;
    }

    // Filter to readable image files with supported extensions, sorted alphabetically
    const imageFiles = dirEntries
      .filter((f) => SUPPORTED_IMAGE_EXTS.has(extname(f).toLowerCase()))
      .sort();

    if (imageFiles.length === 0) {
      errors.push({
        path: `products/${yamlProduct.productSlug}/`,
        message: `Product '${yamlProduct.productSlug}' has no readable images (.jpg, .jpeg, .png, .webp)`,
      });
      continue;
    }

    // Verify each image is actually readable [FR5]
    const readableImages = [];
    for (const imageFile of imageFiles) {
      const imagePath = join(productDir, imageFile);
      try {
        await access(imagePath, fsConstants.R_OK);
        readableImages.push(imageFile);
      } catch {
        errors.push({
          path: `products/${yamlProduct.productSlug}/${imageFile}`,
          message: `Image file is not readable: ${imageFile}`,
        });
      }
    }

    if (readableImages.length === 0) {
      continue;
    }

    const images = readableImages.map((filename, idx) => ({
      filename: `products/${yamlProduct.productSlug}/${filename}`,
      altText: null,
      order: idx,
    }));

    productInputs.push({
      productSlug: yamlProduct.productSlug,
      name: yamlProduct.name,
      images,
      purchaseMode: yamlProduct.purchaseMode,
      price: yamlProduct.price ?? null,
      dimensions: yamlProduct.dimensions ?? null,
      material: yamlProduct.material ?? null,
      editionInfo: yamlProduct.editionInfo ?? null,
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  // ── 5. Check for optional collection image ────────────────────────────────
  let collectionImagePath: string | null = null;
  for (const name of COLLECTION_IMAGE_NAMES) {
    const candidate = join(inputDirPath, name);
    try {
      await access(candidate, fsConstants.R_OK);
      collectionImagePath = candidate;
      break;
    } catch {
      // not found — try next
    }
  }

  // ── 6. Assemble and validate the final InputDirectory ─────────────────────
  const assembled = {
    artistSlug,
    artistName: artistYaml.artistName,
    socialLinks: artistYaml.socialLinks,
    founderNotes: artistYaml.founderNotes ?? null,
    products: productInputs,
    collectionImagePath,
  };

  const finalResult = InputDirectorySchema.safeParse(assembled);
  if (!finalResult.success) {
    for (const issue of finalResult.error.issues) {
      errors.push({ path: issue.path.join('.'), message: issue.message });
    }
    return { ok: false, errors };
  }

  return { ok: true, data: finalResult.data };
}
