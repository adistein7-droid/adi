import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stringify as toYaml } from 'yaml';

export interface TestProduct {
  folderName: string;
  name: string;
  purchaseMode: 'priced' | 'contact_for_price';
  price?: number;
  dimensions?: string;
  material?: string;
  editionInfo?: string;
  group?: string;
  imageFiles?: string[];
}

export interface TestArtistInput {
  artistSlug?: string;
  artistName?: string;
  socialLinks?: Array<{ platform: string; url: string }>;
  founderNotes?: string;
  products?: TestProduct[];
  includeCollectionImage?: boolean;
}

/**
 * Creates a temporary artist input directory for testing.
 *
 * New structure (flat product folders, each with product.yaml):
 * ```
 * <artistSlug>/
 *   artist.yaml
 *   01-test-product/
 *     product.yaml
 *     01_hero.jpg
 *   collection_image.jpg  (if includeCollectionImage)
 * ```
 */
export async function createTestInputDir(opts: TestArtistInput = {}): Promise<string> {
  const baseDir = await mkdtemp(join(tmpdir(), 'adi_s-test-'));
  const artistSlug = opts.artistSlug ?? 'test-artist';
  const inputDir = join(baseDir, artistSlug);
  await mkdir(inputDir, { recursive: true });

  const products = opts.products ?? [
    {
      folderName: '01-test-product',
      name: 'Test Product 1',
      purchaseMode: 'priced' as const,
      price: 1000,
      imageFiles: ['01_hero.jpg'],
    },
  ];

  const artistYaml = {
    artistName: opts.artistName ?? 'Test Artist',
    socialLinks: opts.socialLinks ?? [],
    founderNotes: opts.founderNotes ?? null,
  };

  await writeFile(join(inputDir, 'artist.yaml'), toYaml(artistYaml));

  for (const product of products) {
    const productDir = join(inputDir, product.folderName);
    await mkdir(productDir, { recursive: true });

    const productYaml = {
      name: product.name,
      purchaseMode: product.purchaseMode,
      ...(product.price !== undefined && { price: product.price }),
      ...(product.dimensions !== undefined && { dimensions: product.dimensions }),
      ...(product.material !== undefined && { material: product.material }),
      ...(product.editionInfo !== undefined && { editionInfo: product.editionInfo }),
      ...(product.group !== undefined && { group: product.group }),
    };
    await writeFile(join(productDir, 'product.yaml'), toYaml(productYaml));

    const images = product.imageFiles ?? ['01_hero.jpg'];
    for (const imgFile of images) {
      await writeFile(join(productDir, imgFile), 'fake-image-content');
    }
  }

  if (opts.includeCollectionImage) {
    await writeFile(join(inputDir, 'collection_image.jpg'), 'fake-collection-image');
  }

  return inputDir;
}
