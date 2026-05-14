import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stringify as toYaml } from 'yaml';

export interface TestProduct {
  productSlug: string;
  name: string;
  purchaseMode: 'priced' | 'contact_for_price';
  price?: number;
  dimensions?: string;
  material?: string;
  editionInfo?: string;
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
 * Returns the path to the created directory.
 */
export async function createTestInputDir(opts: TestArtistInput = {}): Promise<string> {
  const baseDir = await mkdtemp(join(tmpdir(), 'adi_s-test-'));
  const artistSlug = opts.artistSlug ?? 'test-artist';
  const inputDir = join(baseDir, artistSlug);
  await mkdir(inputDir, { recursive: true });

  const products = opts.products ?? [
    {
      productSlug: 'test-product-1',
      name: 'Test Product 1',
      purchaseMode: 'priced' as const,
      price: 1000,
      imageFiles: ['01_hero.jpg'],
    },
  ];

  const yamlContent = {
    artistName: opts.artistName ?? 'Test Artist',
    socialLinks: opts.socialLinks ?? [],
    founderNotes: opts.founderNotes ?? null,
    products: products.map(({ imageFiles: _ignored, ...p }) => p),
  };

  await writeFile(join(inputDir, 'artist.yaml'), toYaml(yamlContent));

  const productsDir = join(inputDir, 'products');
  await mkdir(productsDir, { recursive: true });

  for (const product of products) {
    const productDir = join(productsDir, product.productSlug);
    await mkdir(productDir, { recursive: true });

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
