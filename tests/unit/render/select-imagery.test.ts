import { describe, it, expect } from 'vitest';
import { selectImagery, type DesignLanguageImage } from '../../../src/render/select-imagery.js';

function img(
  type: DesignLanguageImage['type'],
  confidence: number,
  url = `https://example.com/${type}-${confidence}.jpg`,
): DesignLanguageImage {
  return {
    url,
    sourceDescription: `${type} image`,
    citation: 'test',
    rationale: 'test',
    type,
    confidence,
  };
}

describe('selectImagery', () => {
  it('returns empty array for empty input', () => {
    expect(selectImagery([])).toEqual([]);
  });

  it('returns single candidate unchanged', () => {
    const candidate = img('portrait', 0.9);
    expect(selectImagery([candidate])).toEqual([candidate]);
  });

  it('caps results at 3', () => {
    const candidates = [
      img('portrait', 0.9),
      img('studio', 0.8),
      img('work_in_situ', 0.7),
      img('editorial', 0.95),
      img('other', 0.6),
    ];
    expect(selectImagery(candidates)).toHaveLength(3);
  });

  it('prefers type-diversity in pass 1: portrait + studio + work_in_situ', () => {
    const candidates = [
      img('editorial', 0.99),
      img('portrait', 0.7),
      img('studio', 0.75),
      img('work_in_situ', 0.6),
    ];
    const result = selectImagery(candidates);
    const types = result.map((r) => r.type);
    expect(types).toContain('portrait');
    expect(types).toContain('studio');
    expect(types).toContain('work_in_situ');
    // editorial has higher confidence but gets displaced by type-diversity pass
    expect(types).not.toContain('editorial');
  });

  it('fills remaining slots with highest-confidence candidates in pass 2', () => {
    const candidates = [
      img('portrait', 0.9),
      img('editorial', 0.85), // pass 2 filler
      img('other', 0.6),
    ];
    // No studio or work_in_situ available — pass 1 picks portrait only, pass 2 fills with editorial + other
    const result = selectImagery(candidates);
    expect(result).toHaveLength(3);
    expect(result[0].type).toBe('portrait');
    expect(result[1].type).toBe('editorial');
    expect(result[2].type).toBe('other');
  });

  it('picks highest-confidence per type in pass 1, does not double-include lower-confidence same type when better fill exists', () => {
    const candidates = [
      img('portrait', 0.5, 'https://example.com/a.jpg'),
      img('portrait', 0.95, 'https://example.com/b.jpg'), // higher confidence — pass 1 picks this
      img('studio', 0.8),
      img('editorial', 0.7), // pass 2 prefers this over portrait(0.5) since it's higher-confidence unused
    ];
    const result = selectImagery(candidates);
    const portraits = result.filter((r) => r.type === 'portrait');
    expect(portraits).toHaveLength(1);
    expect(portraits[0].confidence).toBe(0.95);
  });

  it('handles all same type — fills purely by confidence', () => {
    const candidates = [
      img('editorial', 0.6),
      img('editorial', 0.9),
      img('editorial', 0.75),
      img('editorial', 0.5),
    ];
    const result = selectImagery(candidates);
    expect(result).toHaveLength(3);
    // Should be sorted descending: 0.9, 0.75, 0.6
    expect(result[0].confidence).toBe(0.9);
    expect(result[1].confidence).toBe(0.75);
    expect(result[2].confidence).toBe(0.6);
  });

  it('does not mutate input array', () => {
    const candidates = [img('portrait', 0.8), img('studio', 0.7)];
    const original = JSON.stringify(candidates);
    selectImagery(candidates);
    expect(JSON.stringify(candidates)).toBe(original);
  });

  it('handles fewer than 3 candidates gracefully', () => {
    const candidates = [img('portrait', 0.8), img('studio', 0.7)];
    expect(selectImagery(candidates)).toHaveLength(2);
  });

  it('pass-2 editorial fills when only 2 priority types present', () => {
    const candidates = [
      img('portrait', 0.9),
      img('studio', 0.8),
      img('editorial', 0.99), // pass 2 — highest remaining
      img('other', 0.5),
    ];
    const result = selectImagery(candidates);
    expect(result).toHaveLength(3);
    const types = result.map((r) => r.type);
    expect(types).toContain('portrait');
    expect(types).toContain('studio');
    expect(types).toContain('editorial');
  });
});
