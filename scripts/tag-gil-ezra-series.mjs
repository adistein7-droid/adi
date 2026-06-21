/**
 * @deprecated Use tag-artist-series.mjs gil-ezra instead.
 * Thin wrapper kept for backward compatibility.
 *
 *   node --env-file=.env scripts/tag-gil-ezra-series.mjs [--apply]
 */

console.warn('Note: prefer scripts/tag-artist-series.mjs gil-ezra [--apply]');

const { spawnSync } = await import('node:child_process');
const { dirname, join } = await import('node:path');
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const args = ['--env-file=.env', join(__dirname, 'tag-artist-series.mjs'), 'gil-ezra'];
if (process.argv.includes('--apply')) args.push('--apply');

const r = spawnSync(process.execPath, args, { stdio: 'inherit', cwd: join(__dirname, '..') });
process.exit(r.status ?? 1);
