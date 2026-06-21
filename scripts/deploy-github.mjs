/**
 * Trigger Hostinger deploy via GitHub Actions (works when local FTP is blocked).
 *
 * Requires: gh CLI authenticated, secrets set on adistein7-droid/guzmmelier
 * Optional env: GUZMMELIER_GITHUB_REPO=owner/repo, GH_PATH=full/path/to/gh.exe
 */

import { spawnSync } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ADI_ROOT = join(__dirname, '..');
const SITE_ROOT = resolve(
  process.env.GUZMMELIER_SITE_PATH ?? join(ADI_ROOT, '..', 'guzmmelier-site'),
);
const REPO = process.env.GUZMMELIER_GITHUB_REPO ?? 'adistein7-droid/guzmmelier';
const PUSH = !process.argv.includes('--no-push');

function resolveGh() {
  if (process.env.GH_PATH && existsSync(process.env.GH_PATH)) return process.env.GH_PATH;
  const candidates = [
    'C:\\Program Files\\GitHub CLI\\gh.exe',
    'C:\\Program Files (x86)\\GitHub CLI\\gh.exe',
  ];
  for (const p of candidates) if (existsSync(p)) return p;
  return 'gh';
}

function run(cmd, args, cwd = ADI_ROOT, inherit = true) {
  const r = spawnSync(cmd, args, {
    cwd,
    stdio: inherit ? 'inherit' : 'pipe',
    shell: false,
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.status})`);
  return inherit ? '' : (r.stdout?.trim() ?? '');
}

async function main() {
  await stat(SITE_ROOT);
  const gh = resolveGh();

  if (PUSH) {
    const dirty = run('git', ['status', '--porcelain'], SITE_ROOT, false);
    if (dirty) {
      console.log('→ Committing site changes before remote deploy…');
      run('git', ['add', '-A'], SITE_ROOT);
      run('git', ['commit', '-m', 'chore: site publish via adi_s'], SITE_ROOT);
    }
    console.log('→ Pushing to GitHub…');
    run('git', ['push', 'origin', 'HEAD'], SITE_ROOT);
  }

  console.log(`→ Triggering GitHub Actions deploy (${REPO})…`);
  run(gh, ['workflow', 'run', 'deploy-hostinger.yml', '--repo', REPO, '--ref', 'main']);

  console.log(`\n✓ Deploy started: https://github.com/${REPO}/actions`);
  console.log('  Usually completes in 2–4 minutes. Hard refresh guzmmelier.com after.');
}

main().catch((e) => {
  console.error(e.message ?? e);
  console.error('\nOne-time setup: docs/hostinger-auto-deploy.md');
  console.error('If gh was just installed: close and reopen PowerShell, or run:');
  console.error('  $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")');
  process.exit(1);
});
