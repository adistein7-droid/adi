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

  it('populates product images from the filesystem', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const product = result.data.products.find((p) => p.productSlug === 'summer-bronze-1');
    expect(product).toBeDefined();
    expect(product!.images).toHaveLength(2);
    expect(product!.images[0].order).toBe(0);
    expect(product!.images[1].order).toBe(1);
  });

  it('sets image filenames as relative paths from artist dir root', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const product = result.data.products.find((p) => p.productSlug === 'summer-bronze-1');
    expect(product!.images[0].filename).toMatch(/^products\/summer-bronze-1\//);
  });

  it('parses priced product with price, dimensions, material', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const product = result.data.products.find((p) => p.productSlug === 'summer-bronze-1');
    expect(product!.purchaseMode).toBe('priced');
    expect(product!.price).toBe(3500);
    expect(product!.dimensions).toBe('42 × 15 × 12 cm');
    expect(product!.material).toBe('Cast bronze, lost-wax method');
  });

  it('parses contact_for_price product with null price', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const product = result.data.products.find((p) => p.productSlug === 'untitled-figure-2');
    expect(product!.purchaseMode).toBe('contact_for_price');
    expect(product!.price).toBeNull();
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
    // Remove artist.yaml
    const { unlink } = await import('node:fs/promises');
    const { join: pathJoin } = await import('node:path');
    await unlink(pathJoin(dir, 'artist.yaml'));

    const result = await parseInputDir(dir);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0].path).toContain('artist.yaml');
  });

  it('returns error when product folder is missing [FR6]', async () => {
    const result = await parseInputDir(join(FIXTURES, 'invalid-input-missing-product-folder'));
    expect(result.ok).toBe(false);
    if (result.ok) return;

    const folderError = result.errors.find((e) =>
      e.message.toLowerCase().includes('product folder missing'),
    );
    expect(folderError).toBeDefined();
    expect(folderError!.path).toContain('product-with-no-folder');
  });

  it('returns error when product has no images [FR5, FR6]', async () => {
    const result = await parseInputDir(join(FIXTURES, 'invalid-input-no-images'));
    expect(result.ok).toBe(false);
    if (result.ok) return;

    const imageError = result.errors.find((e) => e.message.toLowerCase().includes('no readable images'));
    expect(imageError).toBeDefined();
    expect(imageError!.path).toContain('product-no-images');
  });

  it('returns errors identifying product and field [FR6]', async () => {
    const dir = await createTestInputDir({
      products: [
        {
          productSlug: 'missing-images-product',
          name: 'Missing Images',
          purchaseMode: 'priced',
          price: 100,
          imageFiles: [],
        },
      ],
    });

    const result = await parseInputDir(dir);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors.some((e) => e.path.includes('missing-images-product'))).toBe(true);
  });

  it('returns error when artist.yaml has invalid YAML', async () => {
    const { writeFile } = await import('node:fs/promises');
    const { mkdtemp, mkdir } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join: pathJoin } = await import('node:path');

    const base = await mkdtemp(pathJoin(tmpdir(), 'adi_s-test-invalid-yaml-'));
    const artistDir = pathJoin(base, 'bad-artist');
    await mkdir(artistDir, { recursive: true });
    await writeFile(pathJoin(artistDir, 'artist.yaml'), 'invalid: yaml: {{{');
    await mkdir(pathJoin(artistDir, 'products'), { recursive: true });

    const result = await parseInputDir(artistDir);
    expect(result.ok).toBe(false);
  });

  it('returns schema error when required artist fields are missing', async () => {
    const { writeFile } = await import('node:fs/promises');
    const { mkdtemp, mkdir } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join: pathJoin } = await import('node:path');

    const base = await mkdtemp(pathJoin(tmpdir(), 'adi_s-test-missing-fields-'));
    const artistDir = pathJoin(base, 'no-name-artist');
    await mkdir(artistDir, { recursive: true });
    // missing artistName, missing products
    await writeFile(pathJoin(artistDir, 'artist.yaml'), 'socialLinks: []\n');
    await mkdir(pathJoin(artistDir, 'products'), { recursive: true });

    const result = await parseInputDir(artistDir);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe('parseInputDir — exit code contract [Story 2.3]', () => {
  it('valid input returns ok:true with no errors', async () => {
    const result = await parseInputDir(join(FIXTURES, 'valid-input'));
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('Expected ok:true but got errors: ' + JSON.stringify(result.errors));
  });

  it('invalid input returns ok:false, never throws', async () => {
    const result = await parseInputDir('/does-not-exist');
    expect(result.ok).toBe(false);
  });
});
