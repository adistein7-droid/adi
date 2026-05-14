import { z } from 'zod/v4';

/**
 * Wraps a Zod schema as `.optional().nullable()`.
 *
 * Bare `.optional()` is BANNED in src/schemas/ — OpenAI structured outputs
 * reject properties that are optional-but-not-nullable in the underlying JSON
 * Schema. This helper satisfies both the runtime contract and the CI guard.
 *
 * [AR7, Decision 1.1 #4]
 */
export function nullableOptional<T extends z.ZodTypeAny>(schema: T) {
  return schema.optional().nullable();
}
