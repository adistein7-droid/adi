import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ResearchInputSchema, ResearchReportSchema } from '../../../src/schemas/research.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, '../../fixtures/research');

describe('ResearchInputSchema [Story 3.1, AR9]', () => {
  it('parses a valid research input fixture', async () => {
    const raw = JSON.parse(await readFile(join(FIXTURES, 'valid-input.json'), 'utf8'));
    const result = ResearchInputSchema.safeParse(raw);
    expect(result.success).toBe(true);
  });

  it('requires artistName', () => {
    const result = ResearchInputSchema.safeParse({ socialLinks: [], products: [] });
    expect(result.success).toBe(false);
  });

  it('accepts null founderNotes', () => {
    const result = ResearchInputSchema.safeParse({
      artistName: 'Test',
      socialLinks: [],
      founderNotes: null,
      products: [],
    });
    expect(result.success).toBe(true);
  });

  it('carries group field through products', () => {
    const raw = {
      artistName: 'Test',
      socialLinks: [],
      products: [{
        productSlug: '01-test',
        name: 'Test',
        images: [{ filename: 'test.jpg', altText: null, order: 0 }],
        purchaseMode: 'priced',
        price: 100,
        dimensions: null,
        material: null,
        editionInfo: null,
        group: 'test-series',
      }],
    };
    const result = ResearchInputSchema.safeParse(raw);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.products[0].group).toBe('test-series');
  });
});

describe('ResearchReportSchema [Story 3.1, FR12, Decision 1.2 amendment]', () => {
  it('parses a valid research report fixture', async () => {
    const raw = JSON.parse(await readFile(join(FIXTURES, 'valid-report.json'), 'utf8'));
    const result = ResearchReportSchema.safeParse(raw);
    expect(result.success).toBe(true);
  });

  it('verifiedFacts and inferredAnalysis are structurally separate (FR12)', async () => {
    const raw = JSON.parse(await readFile(join(FIXTURES, 'valid-report.json'), 'utf8'));
    const result = ResearchReportSchema.safeParse(raw);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.verifiedFacts).toBeDefined();
    expect(result.data.inferredAnalysis).toBeDefined();
  });

  it('includes designLanguageImagery in inferredAnalysis [Decision 5 / Decision 1.2 amendment]', async () => {
    const raw = JSON.parse(await readFile(join(FIXTURES, 'valid-report.json'), 'utf8'));
    const result = ResearchReportSchema.safeParse(raw);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(Array.isArray(result.data.inferredAnalysis.designLanguageImagery)).toBe(true);
  });

  it('accepts designLanguageImagery with any string url (uri format removed for OpenAI compatibility)', () => {
    const result = ResearchReportSchema.safeParse({
      verifiedFacts: { artistName: 'Test', publicSocialLinks: [], quotedFromArtist: [], founderProvidedNotes: null },
      inferredAnalysis: {
        visualStyle: [],
        collectorAppeal: 'test',
        pageMoodRecommendation: { palette: [], moodKeywords: [], rationale: '' },
        designLanguageImagery: [{ url: 'not-a-url', sourceDescription: '', citation: '', rationale: '', type: 'portrait', confidence: 0.5 }],
      },
      dataConfidence: 'high',
      lowConfidenceReasons: null,
      groupingSuggestions: null,
    });
    // z.string().url() was replaced with z.string() because OpenAI's structured output
    // API rejects JSON schemas containing "format": "uri". URL correctness is the model's responsibility.
    expect(result.success).toBe(true);
  });

  it('accepts null groupingSuggestions', async () => {
    const raw = JSON.parse(await readFile(join(FIXTURES, 'valid-report.json'), 'utf8'));
    raw.groupingSuggestions = null;
    const result = ResearchReportSchema.safeParse(raw);
    expect(result.success).toBe(true);
  });

  it('accepts valid groupingSuggestions [Amendment Decision 1.2 #7]', async () => {
    const raw = JSON.parse(await readFile(join(FIXTURES, 'valid-report.json'), 'utf8'));
    raw.groupingSuggestions = [{ productSlugs: ['01-a', '01-b'], rationale: 'Same series' }];
    const result = ResearchReportSchema.safeParse(raw);
    expect(result.success).toBe(true);
  });

  it('rejects invalid dataConfidence value', () => {
    const result = ResearchReportSchema.safeParse({
      verifiedFacts: { artistName: 'Test', publicSocialLinks: [], quotedFromArtist: [], founderProvidedNotes: null },
      inferredAnalysis: {
        visualStyle: [],
        collectorAppeal: 'test',
        pageMoodRecommendation: { palette: [], moodKeywords: [], rationale: '' },
        designLanguageImagery: [],
      },
      dataConfidence: 'very_high',
      lowConfidenceReasons: null,
      groupingSuggestions: null,
    });
    expect(result.success).toBe(false);
  });
});
