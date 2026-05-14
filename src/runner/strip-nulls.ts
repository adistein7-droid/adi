/**
 * Recursively replace `null` with `undefined` in a plain object/array.
 * Called by `runAgent` after parsing so consumers of agent outputs
 * only ever see `T | undefined`, never `T | null | undefined`. [Decision 1.1 #5]
 */
export function stripNulls<T>(value: T): T {
  if (value === null) return undefined as unknown as T;
  if (Array.isArray(value)) return value.map(stripNulls) as unknown as T;
  if (typeof value === 'object' && value !== null) {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      result[k] = stripNulls(v);
    }
    return result as T;
  }
  return value;
}
