import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { DesignSystemSchema, type DesignSystem } from '../schemas/design-system.js';
import { ConfigError } from '../errors/map-to-exit-code.js';

export { DesignSystemSchema, type DesignSystem };

/**
 * Load and validate `config/design-system.yaml`.
 * Throws `ConfigError` (exit code 1) if missing, unparseable, or schema-invalid.
 */
export async function loadDesignSystem(
  configPath = join(process.cwd(), 'config', 'design-system.yaml'),
): Promise<DesignSystem> {
  let raw: string;
  try {
    raw = await readFile(configPath, 'utf8');
  } catch {
    throw new ConfigError('design-system', [
      `Cannot read design system file: ${configPath}`,
      'Create config/design-system.yaml (see guzmmelier-site/docs/design-system.md)',
    ]);
  }

  let parsed: unknown;
  try {
    parsed = parseYaml(raw);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new ConfigError('design-system', [`Invalid YAML in ${configPath}: ${msg}`]);
  }

  const result = DesignSystemSchema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new ConfigError('design-system', issues);
  }

  return result.data;
}
