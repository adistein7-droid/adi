import { describe, it, expect } from 'vitest';
import { interpolate, clearPromptCache } from '../../../src/runner/prompts.js';

describe('interpolate [Story 3.3, Decision 1.1 #11]', () => {
  it('replaces a single {{var}} placeholder', () => {
    expect(interpolate('Hello {{name}}!', { name: 'Elena' })).toBe('Hello Elena!');
  });

  it('replaces multiple distinct placeholders', () => {
    const result = interpolate('{{a}} and {{b}}', { a: 'one', b: 'two' });
    expect(result).toBe('one and two');
  });

  it('renders null values as empty string', () => {
    expect(interpolate('Value: {{x}}', { x: null })).toBe('Value: ');
  });

  it('renders undefined values as empty string', () => {
    expect(interpolate('Value: {{x}}', { x: undefined })).toBe('Value: ');
  });

  it('leaves unmatched placeholders as-is', () => {
    expect(interpolate('Hello {{missing}}!', {})).toBe('Hello {{missing}}!');
  });

  it('joins arrays with newline', () => {
    const result = interpolate('Items:\n{{list}}', { list: ['a', 'b', 'c'] });
    expect(result).toBe('Items:\na\nb\nc');
  });

  it('converts number values to string', () => {
    expect(interpolate('Price: {{price}}', { price: 3500 })).toBe('Price: 3500');
  });

  it('replaces same placeholder multiple times', () => {
    const result = interpolate('{{name}} is {{name}}', { name: 'Elena' });
    expect(result).toBe('Elena is Elena');
  });

  it('serialises a plain object as pretty-printed JSON', () => {
    const result = interpolate('Config: {{cfg}}', { cfg: { ns: 'adi_s', key: 'slug' } });
    expect(result).toContain('"ns": "adi_s"');
    expect(result).toContain('"key": "slug"');
  });

  it('serialises an array of objects as pretty-printed JSON', () => {
    const result = interpolate('Products: {{items}}', {
      items: [{ name: 'A' }, { name: 'B' }],
    });
    expect(result).toContain('"name": "A"');
    expect(result).toContain('"name": "B"');
  });

  it('resolves a dotted-path placeholder', () => {
    const result = interpolate('NS: {{cfg.namespace}}', {
      cfg: { namespace: 'adi_s', version: 1 },
    });
    expect(result).toBe('NS: adi_s');
  });

  it('leaves dotted path as-is when intermediate key is missing', () => {
    const result = interpolate('Val: {{a.b.c}}', { a: {} });
    expect(result).toBe('Val: {{a.b.c}}');
  });
});

describe('clearPromptCache', () => {
  it('does not throw', () => {
    expect(() => clearPromptCache()).not.toThrow();
  });
});
