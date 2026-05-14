import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod/v4';
import { ConfigError } from '../errors/map-to-exit-code.js';

export const BrandRulesSchema = z.object({
  voicePrinciples: z.array(z.string()).min(1),
  bannedPhrases: z.array(z.string()),
  requiredCapabilities: z.array(z.string()),
});

export type BrandRules = z.infer<typeof BrandRulesSchema>;

/**
 * Load and validate `config/brand-rules.yaml`.
 * Throws `ConfigError` (exit code 1) if missing, unparseable, or schema-invalid.
 * [Story 4.1, AR22, NFR14]
 */
export async function loadBrandRules(
  configPath = join(process.cwd(), 'config', 'brand-rules.yaml'),
): Promise<BrandRules> {
  let raw: string;
  try {
    raw = await readFile(configPath, 'utf8');
  } catch {
    throw new ConfigError('brand-rules', [
      `Cannot read brand rules file: ${configPath}`,
      'Create config/brand-rules.yaml (see config/brand-rules.yaml for reference)',
    ]);
  }

  let parsed: unknown;
  try {
    parsed = parseYaml(raw);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new ConfigError('brand-rules', [`Invalid YAML in ${configPath}: ${msg}`]);
  }

  const result = BrandRulesSchema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues.map(
      (i) => `${i.path.join('.')}: ${i.message}`,
    );
    throw new ConfigError('brand-rules', issues);
  }

  return result.data;
}
