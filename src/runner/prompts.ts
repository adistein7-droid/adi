import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Module-level cache: path → template string. Read on first use. [Decision 1.1 #11] */
const templateCache = new Map<string, string>();

/**
 * Load a prompt template from disk (relative to project root), cache it,
 * and interpolate `{{varName}}` placeholders from `variables`.
 *
 * Rules:
 * - Only keys present in `variables` are substituted.
 * - Missing keys in the template (no matching variable) are left as-is.
 * - `null` and `undefined` values render as empty string.
 * - Arrays render as a newline-joined list of their string representations.
 */
export async function loadPrompt(
  templatePath: string,
  variables: Record<string, unknown>,
): Promise<string> {
  let template = templateCache.get(templatePath);

  if (!template) {
    const fullPath = join(process.cwd(), templatePath);
    template = await readFile(fullPath, 'utf8');
    templateCache.set(templatePath, template);
  }

  return interpolate(template, variables);
}

/** Exposed for testing without filesystem access. */
export function interpolate(template: string, variables: Record<string, unknown>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
    if (!(key in variables)) return match;
    const value = variables[key];
    if (value == null) return '';
    if (Array.isArray(value)) return value.map(String).join('\n');
    return String(value);
  });
}

/** Clear the cache — useful in tests that swap template content. */
export function clearPromptCache(): void {
  templateCache.clear();
}
