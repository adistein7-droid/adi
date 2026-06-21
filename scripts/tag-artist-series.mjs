/**
 * Tag products with series labels + adi_s metafields from config/artists/<handle>.yaml
 *
 *   node --env-file=.env scripts/tag-artist-series.mjs <handle> [--apply]
 *   node --env-file=.env scripts/tag-artist-series.mjs gil-ezra --apply
 */

import { loadArtistConfig } from './lib/load-artist-config.mjs';
import { tagArtistSeries } from './lib/tag-series.mjs';

const handle = process.argv.slice(2).find((a) => !a.startsWith('-'));
const APPLY = process.argv.includes('--apply');

if (!handle) {
  console.error('Usage: tag-artist-series.mjs <artist-handle> [--apply]');
  process.exit(1);
}

async function main() {
  const cfg = await loadArtistConfig(handle);
  console.log(APPLY ? `=== TAG SERIES: ${cfg.displayName} (APPLY) ===` : `=== DRY RUN: ${cfg.displayName} ===`);

  const { tagged, skipped } = await tagArtistSeries(cfg, APPLY);
  console.log(`\nDone. ${tagged} tagged, ${skipped} skipped.`);
  if (!APPLY) console.log('Re-run with --apply to execute.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
