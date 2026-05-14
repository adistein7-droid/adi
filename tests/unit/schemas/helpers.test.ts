import { describe, it, expect } from 'vitest';
import { z } from 'zod/v4';
import { nullableOptional } from '../../../src/schemas/_helpers.js';

describe('nullableOptional helper [AR7, Decision 1.1 #4]', () => {
  it('produces a schema that accepts undefined', () => {
    const schema = nullableOptional(z.string());
    expect(schema.parse(undefined)).toBeUndefined();
  });

  it('produces a schema that accepts null', () => {
    const schema = nullableOptional(z.string());
    expect(schema.parse(null)).toBeNull();
  });

  it('produces a schema that accepts the base type', () => {
    const schema = nullableOptional(z.string());
    expect(schema.parse('hello')).toBe('hello');
  });

  it('rejects values that fail the base type', () => {
    const schema = nullableOptional(z.number());
    expect(() => schema.parse('not-a-number')).toThrow();
  });

  it('works with complex types (z.object)', () => {
    const schema = nullableOptional(z.object({ name: z.string() }));
    expect(schema.parse(null)).toBeNull();
    expect(schema.parse({ name: 'Elena' })).toEqual({ name: 'Elena' });
  });
});
