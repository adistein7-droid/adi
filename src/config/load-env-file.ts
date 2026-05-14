import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Reads a .env file and populates process.env with any keys not already set.
 * Already-set variables (e.g. from the shell) take precedence — never overwrite.
 *
 * Supports:
 *   KEY=value
 *   KEY="quoted value"
 *   KEY='single quoted'
 *   # comment lines
 *   blank lines
 *
 * Does NOT use the `dotenv` package (AR3).
 * Called once at CLI startup before any credential checks. [Story 1.5, FR47]
 */
export function loadEnvFile(envPath = resolve(process.cwd(), '.env')): void {
  if (!existsSync(envPath)) return;

  const lines = readFileSync(envPath, 'utf8').split('\n');

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;

    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;

    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();

    // Strip surrounding quotes (single or double)
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }

    // Only set if not already present in the environment
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}
