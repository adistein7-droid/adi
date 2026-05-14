import { readFile, readdir, access, stat } from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import { join, basename, extname } from 'node:path';
import { parse as parseYaml } from 'yaml';
import {
  ArtistYamlSchema,
  ProductYamlSchema,
  InputDirectorySchema,
  type InputDirectory,
} from '../schemas/input.js';
import type { ValidationIssue } from '../errors/map-to-exit-code.js';

/** Supported image extensions for product images. [Decision 2 #9, FR5] */
const SUPPORTED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

/** Files in the artist folder that are NOT product folders. */
const RESERVED_FILENAMES = new Set([
  'artist.yaml',
  'collection_image.jpg',
  'collection_image.png',
  'collection_image.webp',
]);

export type ParseInputResult =
  | { ok: true; data: InputDirectory }
  | { ok: false; errors: ValidationIssue[] };

/**
 * Parses and validates a structured artist input directory.
 *
 * Expected structure:
 * ```
 * <artist-slug>/
 *   artist.yaml                    # artist name, social links, founder notes
 *   01-summer-bronze/              # number-prefixed folder → sort order
 *     product.yaml                 # name, purchaseMode, price, dimensions, etc.
 *     01_hero.jpg                  # images sorted alphabetically → upload order
 *     02_detail.jpg
 *   02-untitled-figure/
 *     product.yaml
 *     01_hero.jpg
 *   collection_image.jpg           # optional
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
      errors: [
        { path: inputDirPath, message: 'Input directory does not exist or is not readable' },
      ],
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

  // ── 3. Scan for product subfolders ────────────────────────────────────────
  let allEntries: string[];
  try {
    allEntries = await readdir(inputDirPath);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      errors: [{ path: inputDirPath, message: `Cannot list directory: ${msg}` }],
    };
  }

  // Filter to subdirectories only, skipping reserved files and hidden entries
  const productFolderNames: string[] = [];
  for (const entry of allEntries) {
    if (RESERVED_FILENAMES.has(entry)) continue;
    if (entry.startsWith('.')) continue;

    const entryPath = join(inputDirPath, entry);
    try {
      const info = await stat(entryPath);
      if (info.isDirectory()) {
        productFolderNames.push(entry);
      }
    } catch {
      // skip unreadable entries
    }
  }

  // Sort alphabetically — number-prefixed folders (01-..., 02-...) sort naturally
  productFolderNames.sort();

  if (productFolderNames.length === 0) {
    return {
      ok: false,
      errors: [
        {
          path: inputDirPath,
          message:
            'No product folders found. Create one subfolder per product (e.g. 01-summer-bronze/).',
        },
      ],
    };
  }

  // ── 4. For each product folder, read product.yaml + discover images ───────
  const productInputs = [];

  for (const folderName of productFolderNames) {
    const productDir = join(inputDirPath, folderName);
    const productSlug = folderName;

    // Read product.yaml
    const productYamlPath = join(productDir, 'product.yaml');
    let rawProductYaml: unknown;

    try {
      const content = await readFile(productYamlPath, 'utf8');
      rawProductYaml = parseYaml(content);
    } catch {
      errors.push({
        path: `${folderName}/product.yaml`,
        message: `Missing product.yaml in folder '${folderName}'`,
      });
      continue;
    }

    const productResult = ProductYamlSchema.safeParse(rawProductYaml);
    if (!productResult.success) {
      for (const issue of productResult.error.issues) {
        errors.push({
          path: `${folderName}/product.yaml → ${issue.path.join('.')}`,
          message: issue.message,
        });
      }
      continue;
    }

    const productYaml = productResult.data;

    // Discover images in the product folder (sorted alphabetically)
    let dirEntries: string[];
    try {
      dirEntries = await readdir(productDir);
    } catch {
      errors.push({
        path: `${folderName}/`,
        message: `Cannot read product folder '${folderName}'`,
      });
      continue;
    }

    const imageFiles = dirEntries
      .filter((f) => SUPPORTED_IMAGE_EXTS.has(extname(f).toLowerCase()))
      .sort();

    if (imageFiles.length === 0) {
      errors.push({
        path: `${folderName}/`,
        message: `Product '${folderName}' has no images (.jpg, .jpeg, .png, .webp)`,
      });
      continue;
    }

    // Verify each image is readable [FR5]
    const readableImages: string[] = [];
    for (const imageFile of imageFiles) {
      const imagePath = join(productDir, imageFile);
      try {
        await access(imagePath, fsConstants.R_OK);
        readableImages.push(imageFile);
      } catch {
        errors.push({
          path: `${folderName}/${imageFile}`,
          message: `Image file is not readable: ${imageFile}`,
        });
      }
    }

    if (readableImages.length === 0) continue;

    const images = readableImages.map((filename, idx) => ({
      filename: `${folderName}/${filename}`,
      altText: null,
      order: idx,
    }));

    productInputs.push({
      productSlug,
      name: productYaml.name,
      images,
      purchaseMode: productYaml.purchaseMode,
      price: productYaml.price ?? null,
      dimensions: productYaml.dimensions ?? null,
      material: productYaml.material ?? null,
      editionInfo: productYaml.editionInfo ?? null,
      group: productYaml.group ?? null,
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  // ── 5. Check for optional collection image ────────────────────────────────
  let collectionImagePath: string | null = null;
  for (const name of ['collection_image.jpg', 'collection_image.png', 'collection_image.webp']) {
    const candidate = join(inputDirPath, name);
    try {
      await access(candidate, fsConstants.R_OK);
      collectionImagePath = candidate;
      break;
    } catch {
      // not present — try next
    }
  }

  // ── 6. Assemble and validate final InputDirectory ─────────────────────────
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
