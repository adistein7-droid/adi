import { describe, it, expect } from 'vitest';
import { interpolate } from '../../../src/runner/prompts.js';

describe('interpolate — object and dotted-path support [Story 6.2]', () => {
  it('resolves a two-level dotted path', () => {
    const result = interpolate('NS: {{cfg.namespace}}', { cfg: { namespace: 'adi_s' } });
    expect(result).toBe('NS: adi_s');
  });

  it('resolves a three-level dotted path', () => {
    const result = interpolate('Name: {{artist.facts.name}}', {
      artist: { facts: { name: 'Elena Voss' } },
    });
    expect(result).toBe('Name: Elena Voss');
  });

  it('leaves dotted path untouched when root key is missing', () => {
    expect(interpolate('Val: {{missing.key}}', {})).toBe('Val: {{missing.key}}');
  });

  it('leaves dotted path untouched when intermediate key is missing', () => {
    expect(interpolate('Val: {{a.b.c}}', { a: {} })).toBe('Val: {{a.b.c}}');
  });

  it('pretty-prints a plain object as JSON', () => {
    const result = interpolate('Cfg: {{cfg}}', {
      cfg: { defaultVendor: 'Guzmmelier', metafieldNamespace: 'adi_s' },
    });
    expect(result).toContain('"defaultVendor": "Guzmmelier"');
    expect(result).toContain('"metafieldNamespace": "adi_s"');
  });

  it('pretty-prints an array of objects as JSON', () => {
    const result = interpolate('Products: {{items}}', {
      items: [{ productSlug: 'a', purchaseMode: 'priced' }],
    });
    expect(result).toContain('"productSlug": "a"');
    expect(result).toContain('"purchaseMode": "priced"');
  });

  it('still joins arrays of strings with newlines', () => {
    const result = interpolate('Tags: {{tags}}', { tags: ['bronze', 'sculpture'] });
    expect(result).toBe('Tags: bronze\nsculpture');
  });
});
