/**
 * Load canonical artist catalog config from config/artists/<handle>.yaml
 */

import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ARTISTS_DIR = join(__dirname, '..', '..', 'config', 'artists');

export async function loadArtistConfig(handle) {
  const path = join(ARTISTS_DIR, `${handle}.yaml`);
  let raw;
  try {
    raw = await readFile(path, 'utf8');
  } catch {
    throw new Error(
      `Artist config not found: config/artists/${handle}.yaml\nCopy config/artists/_template.yaml and fill it in first.`,
    );
  }
  const cfg = parseYaml(raw);
  if (cfg.handle !== handle) {
    throw new Error(`Config handle mismatch: file is ${handle}.yaml but handle: ${cfg.handle}`);
  }
  return cfg;
}

export async function listArtistConfigs() {
  const { readdir } = await import('node:fs/promises');
  const files = await readdir(ARTISTS_DIR);
  return files.filter((f) => f.endsWith('.yaml') && !f.startsWith('_')).map((f) => f.replace(/\.yaml$/, ''));
}
