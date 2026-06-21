/**
 * Autonomous site publish pipeline (Shopify → build → Hostinger).
 *
 * Run from adi-main root:
 *   node --env-file=.env --import tsx scripts/site-publish.mjs --dry-run
 *   node --env-file=.env --import tsx scripts/site-publish.mjs --apply
 *
 * Env (adi-main .env):
 *   SHOPIFY_* — Admin API (required for Shopify steps)
 *   GUZMMELIER_SITE_PATH — path to guzmmelier-site repo (default: ../guzmmelier-site)
 *   HOSTINGER_FTP_HOST, HOSTINGER_FTP_USER, HOSTINGER_FTP_PASSWORD — deploy (port 21)
 *
 * Deploy modes (--deploy=auto|local|github):
 *   auto   — try local FTP, fall back to GitHub Actions (default)
 *   local  — FTP only
 *   github — push site repo + trigger Actions (works when FTP blocked)
 */

import { spawn } from 'node:child_process';
import { access, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ADI_ROOT = join(__dirname, '..');
const APPLY = process.argv.includes('--apply');
const DRY = !APPLY;
const SKIP_SHOPIFY = process.argv.includes('--skip-shopify');
const SKIP_BUILD = process.argv.includes('--skip-build');
const SKIP_DEPLOY = process.argv.includes('--skip-deploy');
const DEPLOY_ARG = process.argv.find((a) => a.startsWith('--deploy='));
const DEPLOY_MODE =
  DEPLOY_ARG?.split('=')[1] ??
  process.env.HOSTINGER_DEPLOY_MODE ??
  'auto';

const SITE_ROOT = resolve(
  process.env.GUZMMELIER_SITE_PATH ?? join(ADI_ROOT, '..', 'guzmmelier-site'),
);

function runNode(script, args = []) {
  return new Promise((resolvePromise, reject) => {
    const cmd = process.execPath;
    const fullArgs = ['--env-file', join(ADI_ROOT, '.env'), '--import', 'tsx', script, ...args];
    if (APPLY) fullArgs.push('--apply');
    else if (!args.includes('--dry-run')) fullArgs.push('--dry-run');

    const child = spawn(cmd, fullArgs, { cwd: ADI_ROOT, stdio: 'inherit', shell: false });
    child.on('close', (code) => (code === 0 ? resolvePromise() : reject(new Error(`${script} exit ${code}`))));
  });
}

function runNpm(cwd, script) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn('npm', ['run', script], {
      cwd,
      stdio: 'inherit',
      shell: true,
      env: { ...process.env, ...(process.env.VITE_SHOPIFY_STORE_DOMAIN ? {} : {}) },
    });
    child.on('close', (code) => (code === 0 ? resolvePromise() : reject(new Error(`npm ${script} exit ${code}`))));
  });
}

async function main() {
  console.log(DRY ? '=== SITE PUBLISH (dry run) ===' : '=== SITE PUBLISH ===');
  console.log(`Site repo: ${SITE_ROOT}\n`);

  try {
    await stat(SITE_ROOT);
  } catch {
    console.error(`Guzmmelier site not found at ${SITE_ROOT}`);
    console.error('Set GUZMMELIER_SITE_PATH in .env or clone to ../guzmmelier-site');
    process.exit(1);
  }

  if (!SKIP_SHOPIFY) {
    const homepageJson = join(ADI_ROOT, 'inputs', 'site', 'homepage.json');
    try {
      await access(homepageJson);
      console.log('→ Homepage curation (Shopify metafield)');
      await runNode(join(ADI_ROOT, 'scripts', 'set-homepage-curation.mjs'));
    } catch {
      console.log('→ Skip homepage curation (no inputs/site/homepage.json)');
    }

    console.log('→ Site assets (portrait / exhibition if present)');
    await runNode(join(ADI_ROOT, 'scripts', 'upload-site-assets.mjs'));
  }

  if (!SKIP_BUILD) {
    console.log('\n→ Build static site');
    if (DRY) {
      console.log('  [dry-run] would run: npm run build in guzmmelier-site');
    } else {
      await runNpm(SITE_ROOT, 'build');
    }
  }

  if (!SKIP_DEPLOY) {
    console.log(`\n→ Deploy to Hostinger (mode: ${DEPLOY_MODE})`);
    if (DRY) {
      console.log(`  [dry-run] would deploy via ${DEPLOY_MODE}`);
    } else if (DEPLOY_MODE === 'github') {
      await runNode(join(ADI_ROOT, 'scripts', 'deploy-github.mjs'));
    } else if (DEPLOY_MODE === 'local') {
      await runNode(join(ADI_ROOT, 'scripts', 'deploy-hostinger.mjs'));
    } else {
      try {
        await runNode(join(ADI_ROOT, 'scripts', 'deploy-hostinger.mjs'));
      } catch (e) {
        console.log('\n  Local FTP failed — falling back to GitHub Actions…');
        await runNode(join(ADI_ROOT, 'scripts', 'deploy-github.mjs'));
      }
    }
  }

  console.log('\n✓ Site publish complete.');
  if (DRY) console.log('Re-run with --apply to execute.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
