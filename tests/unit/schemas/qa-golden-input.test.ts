import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { BrandRules } from '../../../src/schemas/brand-rules.js';
import type { ContentPackage } from '../../../src/schemas/content.js';
import { QAInputSchema } from '../../../src/schemas/qa.js';
import type { ProductInputType } from '../../../src/schemas/shared.js';
import { assembleQAInput } from '../../../src/pipeline/qa-input.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, '../../fixtures/qa/golden-qa-input.json');

describe('QAInputSchema + assembleQAInput [Story 5.1]', () => {
  it('accepts golden fixture', async () => {
    const raw = await readFile(fixturePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    const result = QAInputSchema.safeParse(parsed);
    expect(result.success, JSON.stringify(result.error?.issues)).toBe(true);
  });

  it('assembleQAInput returns validated object', async () => {
    const raw = await readFile(fixturePath, 'utf8');
    const parsed = JSON.parse(raw) as {
      contentPackage: ContentPackage;
      brandRules: BrandRules;
      founderProducts: ProductInputType[];
    };
    const out = assembleQAInput(parsed.contentPackage, parsed.brandRules, parsed.founderProducts);
    expect(out.contentPackage.generatedCopy.products).toHaveLength(1);
    expect(out.brandRules.voicePrinciples.length).toBeGreaterThan(0);
    expect(out.founderProducts).toHaveLength(1);
    expect(out.founderProducts[0].productSlug).toBe('01-summer-bronze');
    expect(out.founderProducts[0].purchaseMode).toBe('priced');
  });
});
