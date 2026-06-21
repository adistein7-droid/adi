/**
 * Artist onboarding orchestrator — runs the standard post-push checklist.
 *
 *   node --env-file=.env scripts/onboard-artist.mjs <handle> [--apply]
 *   node --env-file=.env scripts/onboard-artist.mjs gil-ezra --apply
 *
 * Steps (Shopify):
 *   1. Verify config/artists/<handle>.yaml exists
 *   2. Tag series (if configured)
 *   3. Publish to Headless + Storefront channels
 *   4. Verify catalog health
 *
 * Steps (manual — printed checklist):
 *   5. Site constants + artist page on guzmmelier-site staging
 *   6. Staging review → merge main
 */

import { access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { loadArtistConfig } from './lib/load-artist-config.mjs';
import { tagArtistSeries } from './lib/tag-series.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const handle = process.argv.slice(2).find((a) => !a.startsWith('-'));
const APPLY = process.argv.includes('--apply');
const SKIP_PUBLISH = process.argv.includes('--skip-publish');
const SKIP_VERIFY = process.argv.includes('--skip-verify');

if (!handle) {
  console.error(`Usage: onboard-artist.mjs <artist-handle> [--apply] [--skip-publish] [--skip-verify]

Before running:
  1. Copy config/artists/_template.yaml → config/artists/<handle>.yaml
  2. adi_s validate inputs/<handle>/
  3. adi_s run inputs/<handle>/
  4. adi_s push outputs/<handle>/run_*/

Then:
  node --env-file=.env scripts/onboard-artist.mjs <handle> --apply

Full playbook: docs/artist-onboarding-playbook.md`);
  process.exit(1);
}

function runNodeScript(scriptRel, extraArgs = []) {
  const scriptPath = join(ROOT, scriptRel);
  return new Promise((resolve, reject) => {
    const args = ['--env-file=.env', scriptPath, handle, ...extraArgs];
    if (APPLY && !scriptRel.includes('verify-artist')) args.push('--apply');
    const child = spawn(process.execPath, args, { cwd: ROOT, stdio: 'inherit' });
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${scriptRel} exited ${code}`))));
  });
}

async function main() {
  const cfg = await loadArtistConfig(handle);
  console.log(APPLY ? `=== ONBOARD ${cfg.displayName} (APPLY) ===` : `=== ONBOARD ${cfg.displayName} (DRY RUN) ===`);
  console.log(`Config: config/artists/${handle}.yaml`);
  console.log(`Site tier: ${cfg.site?.tier ?? '?'} → ${cfg.site?.component ?? 'ArtistDetailGeneric'}\n`);

  // Pre-flight: inputs dir
  const inputsPath = join(ROOT, cfg.shopify?.inputsDir ?? `inputs/${handle}`);
  try {
    await access(inputsPath);
    console.log(`✓ inputs: ${cfg.shopify?.inputsDir ?? `inputs/${handle}`}`);
  } catch {
    console.log(`⚠ inputs dir not found: ${inputsPath} (run adi_s pipeline first)`);
  }

  console.log('\n--- Step 1: Series tags + metafields ---');
  if (cfg.series?.length) {
    const { tagged, skipped } = await tagArtistSeries(cfg, APPLY);
    console.log(`Series: ${tagged} ready, ${skipped} skipped`);
  } else {
    console.log('Flat catalog — no series tagging.');
  }

  if (!SKIP_PUBLISH) {
    console.log('\n--- Step 2: Publish to Headless (+ Storefront if configured) ---');
    const pubArgs = [];
    const channels = cfg.shopify?.publishChannels ?? ['headless'];
    if (channels.includes('online_store') || channels.includes('lovable')) {
      pubArgs.push('--storefront-visible');
    }
    if (APPLY) {
      await runNodeScript(join('scripts', 'publish-artist-headless.mjs'), pubArgs);
    } else {
      console.log('[dry-run] publish-artist-headless.mjs', handle, pubArgs.join(' '), '--apply');
    }
  }

  if (!SKIP_VERIFY && APPLY) {
    console.log('\n--- Step 3: Verify catalog ---');
    await runNodeScript(join('scripts', 'verify-artist.mjs'));
  } else if (!SKIP_VERIFY) {
    console.log('\n--- Step 3: Verify catalog (after --apply) ---');
    console.log(`  node --env-file=.env scripts/verify-artist.mjs ${handle}`);
  }

  console.log('\n--- Step 4: Site integration (guzmmelier-site, staging branch) ---');
  for (const item of cfg.siteChecklist ?? []) {
    console.log(`  ☐ ${item}`);
  }

  console.log('\n--- Step 5: Review & go live ---');
  console.log('  ☐ Hard refresh https://staging.guzmmelier.com/store');
  console.log('  ☐ /artists/' + handle);
  console.log('  ☐ Adi approves → merge staging → main');

  console.log('\n--- Reference ---');
  console.log('  Playbook: docs/artist-onboarding-playbook.md');
  console.log('  Design tier: config/design-system.yaml → templates + referencePages');

  if (!APPLY) {
    console.log('\nRe-run with --apply to execute Shopify steps.');
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
