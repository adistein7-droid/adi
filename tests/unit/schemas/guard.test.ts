import { describe, it, expect } from 'vitest';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCHEMAS_DIR = join(__dirname, '../../../src/schemas');

/**
 * CI guard: enforces that no file under src/schemas/ uses bare `.optional()`
 * not immediately followed by `.nullable()`.
 *
 * Bare `.optional()` without `.nullable()` causes OpenAI structured outputs to
 * reject the JSON Schema at runtime. All optional fields MUST use the
 * `nullableOptional()` helper.
 *
 * Grep equivalent: `! rg -n '\.optional\(\)(?!\.nullable\(\))' src/schemas/`
 *
 * [AR7, Decision 1.1 #4–#5, Story 1.4]
 */
describe('src/schemas/ nullableOptional guard [AR7, Story 1.4]', () => {
  it('contains no bare .optional() not followed by .nullable()', async () => {
    const files = await readdir(SCHEMAS_DIR);
    const tsFiles = files.filter((f) => f.endsWith('.ts'));

    const violations: string[] = [];

    for (const file of tsFiles) {
      const content = await readFile(join(SCHEMAS_DIR, file), 'utf8');
      const lines = content.split('\n');

      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        // Skip comment lines — they may reference .optional() in explanatory text
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
        // Match .optional() NOT immediately followed by .nullable()
        if (/\.optional\(\)(?!\s*\.nullable\(\))/.test(line)) {
          violations.push(`${file}:${idx + 1}: ${line.trim()}`);
        }
      });
    }

    if (violations.length > 0) {
      const msg = [
        'Bare .optional() found in src/schemas/ (must use nullableOptional() instead):',
        ...violations.map((v) => `  ${v}`),
        '',
        'Fix: replace z.someType().optional() with nullableOptional(z.someType())',
        'See: src/schemas/_helpers.ts, AR7, Decision 1.1 #4',
      ].join('\n');
      throw new Error(msg);
    }

    expect(violations).toHaveLength(0);
  });
});
