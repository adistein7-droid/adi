import { describe, it, expect } from 'vitest';
import { stripNulls } from '../../../src/runner/strip-nulls.js';

describe('stripNulls [Decision 1.1 #5]', () => {
  it('returns undefined for null at root', () => {
    expect(stripNulls(null)).toBeUndefined();
  });

  it('leaves non-null primitives unchanged', () => {
    expect(stripNulls('hello')).toBe('hello');
    expect(stripNulls(42)).toBe(42);
    expect(stripNulls(false)).toBe(false);
  });

  it('replaces null values in plain objects', () => {
    const input = { a: 'hello', b: null, c: 0 };
    const result = stripNulls(input);
    expect(result).toEqual({ a: 'hello', b: undefined, c: 0 });
  });

  it('replaces null values in nested objects', () => {
    const input = { outer: { inner: null, value: 'keep' } };
    const result = stripNulls(input);
    expect((result as typeof input).outer.inner).toBeUndefined();
    expect((result as typeof input).outer.value).toBe('keep');
  });

  it('replaces null items in arrays', () => {
    const input = [1, null, 3];
    const result = stripNulls(input) as (number | undefined)[];
    expect(result[0]).toBe(1);
    expect(result[1]).toBeUndefined();
    expect(result[2]).toBe(3);
  });

  it('handles deeply nested mixed structures', () => {
    const input = { list: [{ x: null }, { x: 'keep' }] };
    const result = stripNulls(input) as typeof input;
    expect(result.list[0].x).toBeUndefined();
    expect(result.list[1].x).toBe('keep');
  });
});
