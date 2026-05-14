import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseInputDir } from '../../../src/input/parse-input-dir.js';
import { createTestInputDir } from '../../helpers/create-test-input.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, '../../fixtures');

describe('parseInputDir — valid input [Story 2.1, FR1–FR3]', () => {
  it('parses a valid input directory successfully', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { data } = result;
    expect(data.artistSlug).toBe('valid-input');
    expect(data.artistName).toBe('Elena Voss');
    expect(data.socialLinks).toHaveLength(2);
    expect(data.products).toHaveLength(2);
  });

  it('extracts artist social links correctly', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const link = result.data.socialLinks[0];
    expect(link.platform).toBe('instagram');
    expect(link.url).toBe('https://instagram.com/elenavoss');
  });

  it('discovers products from subfolders and sorts them by folder name', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.products[0].productSlug).toBe('01-summer-bronze');
    expect(result.data.products[1].productSlug).toBe('02-untitled-figure');
  });

  it('reads product metadata from product.yaml', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const product = result.data.products[0];
    expect(product.name).toBe('Summer Bronze No. 1');
    expect(product.purchaseMode).toBe('priced');
    expect(product.price).toBe(3500);
    expect(product.dimensions).toBe('42 × 15 × 12 cm');
    expect(product.material).toBe('Cast bronze, lost-wax method');
  });

  it('populates product images from the product folder, sorted alphabetically', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const product = result.data.products[0];
    expect(product.images).toHaveLength(2);
    expect(product.images[0].order).toBe(0);
    expect(product.images[1].order).toBe(1);
  });

  it('sets image filenames as relative paths from artist dir root', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const product = result.data.products[0];
    expect(product.images[0].filename).toBe('01-summer-bronze/01_hero.jpg');
    expect(product.images[1].filename).toBe('01-summer-bronze/02_detail.jpg');
  });

  it('parses contact_for_price product with null price', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const product = result.data.products[1];
    expect(product.purchaseMode).toBe('contact_for_price');
    expect(product.price).toBeNull();
  });

  it('reads group field from product.yaml [Amendment Decision 1.2 #7]', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.products[0].group).toBe('summer-bronze');
    expect(result.data.products[1].group).toBeNull();
  });

  it('rejects invalid group slug (spaces or uppercase)', async () => {
    const dir = await createTestInputDir({
      products: [
        {
          folderName: '01-bad-group',
          name: 'Bad Group Product',
          purchaseMode: 'priced',
          price: 100,
          imageFiles: ['01_hero.jpg'],
        },
      ],
    });
    const { writeFile } = await import('node:fs/promises');
    const { join: pathJoin } = await import('node:path');
    await writeFile(
      pathJoin(dir, '01-bad-group', 'product.yaml'),
      'name: "Bad"\npurchaseMode: priced\nprice: 100\ngroup: "Summer Bronze"\n',
    );

    const result = await parseInputDir(dir);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.message.toLowerCase().includes('slug'))).toBe(true);
  });

  it('detects optional collection image when present', async () => {
    const dir = await createTestInputDir({ includeCollectionImage: true });
    const result = await parseInputDir(dir);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.collectionImagePath).toContain('collection_image.jpg');
  });

  it('sets collectionImagePath to null when no collection image present', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.collectionImagePath).toBeNull();
  });
});

describe('parseInputDir — error cases [Story 2.2, FR4–FR6]', () => {
  it('returns error when input directory does not exist', async () => {
    const result = await parseInputDir('/nonexistent/path/artist');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0].message).toMatch(/does not exist|not readable/i);
  });

  it('returns error when artist.yaml is missing', async () => {
    const dir = await createTestInputDir();
    const { unlink } = await import('node:fs/promises');
    const { join: pathJoin } = await import('node:path');
    await unlink(pathJoin(dir, 'artist.yaml'));

    const result = await parseInputDir(dir);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0].path).toContain('artist.yaml');
  });

  it('returns error when there are no product folders at all', async () => {
    const result = await parseInputDir(
      join(FIXTURES, 'invalid-input-missing-product-folder'),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0].message).toMatch(/no product folders/i);
  });

  it('returns error when product.yaml is missing from a folder [FR6]', async () => {
    const dir = await createTestInputDir({
      products: [
        {
          folderName: '01-no-yaml-product',
          name: 'No YAML',
          purchaseMode: 'priced',
          price: 100,
          imageFiles: ['01_hero.jpg'],
        },
      ],
    });
    const { unlink } = await import('node:fs/promises');
    const { join: pathJoin } = await import('node:path');
    await unlink(pathJoin(dir, '01-no-yaml-product', 'product.yaml'));

    const result = await parseInputDir(dir);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.message.includes('product.yaml'))).toBe(true);
  });

  it('returns error when product has no images [FR5, FR6]', async () => {
    const result = await parseInputDir(join(FIXTURES, 'invalid-input-no-images'));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.message.toLowerCase().includes('no images'))).toBe(true);
  });

  it('identifies the product folder name in error messages [FR6]', async () => {
    const dir = await createTestInputDir({
      products: [
        {
          folderName: '01-empty-product',
          name: 'Empty Product',
          purchaseMode: 'priced',
          price: 100,
          imageFiles: [],
        },
      ],
    });
    const result = await parseInputDir(dir);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.path.includes('01-empty-product'))).toBe(true);
  });

  it('returns error when artist.yaml has invalid YAML syntax', async () => {
    const { writeFile, mkdtemp, mkdir } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join: pathJoin } = await import('node:path');

    const base = await mkdtemp(pathJoin(tmpdir(), 'adi_s-bad-yaml-'));
    const artistDir = pathJoin(base, 'bad-artist');
    await mkdir(artistDir, { recursive: true });
    await writeFile(pathJoin(artistDir, 'artist.yaml'), 'invalid: yaml: {{{');

    const result = await parseInputDir(artistDir);
    expect(result.ok).toBe(false);
  });

  it('returns error when required artist fields are missing', async () => {
    const { writeFile, mkdtemp, mkdir } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join: pathJoin } = await import('node:path');

    const base = await mkdtemp(pathJoin(tmpdir(), 'adi_s-no-name-'));
    const artistDir = pathJoin(base, 'no-name');
    await mkdir(artistDir, { recursive: true });
    await writeFile(pathJoin(artistDir, 'artist.yaml'), 'socialLinks: []\n');

    const result = await parseInputDir(artistDir);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe('parseInputDir — exit code contract [Story 2.3]', () => {
  it('valid input returns ok:true', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
  });

  it('invalid input returns ok:false without throwing', async () => {
    const result = await parseInputDir('/does-not-exist');
    expect(result.ok).toBe(false);
  });
});
