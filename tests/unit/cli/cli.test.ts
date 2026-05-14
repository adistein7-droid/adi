import { describe, it, expect } from 'vitest';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MAIN_TS = join(__dirname, '../../../src/cli/main.ts');

function runCLI(args: string): string {
  return execSync(`npx tsx "${MAIN_TS}" ${args}`, {
    encoding: 'utf8',
    // Commander writes --help to stdout; --version also stdout
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

describe('CLI smoke tests [Story 1.1 AC2]', () => {
  it('--help lists all four subcommands', () => {
    const output = runCLI('--help');
    expect(output).toContain('run');
    expect(output).toContain('validate');
    expect(output).toContain('push');
    expect(output).toContain('render');
  });

  it('--version outputs a semver version string', () => {
    const output = runCLI('--version');
    expect(output.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('run --help shows input-dir argument', () => {
    const output = runCLI('run --help');
    expect(output).toContain('input-dir');
  });

  it('validate --help shows input-dir argument', () => {
    const output = runCLI('validate --help');
    expect(output).toContain('input-dir');
  });

  it('push --help shows run-dir argument', () => {
    const output = runCLI('push --help');
    expect(output).toContain('run-dir');
  });

  it('render --help shows run-dir and override options', () => {
    const output = runCLI('render --help');
    expect(output).toContain('run-dir');
    expect(output).toContain('--design-mood');
    expect(output).toContain('--imagery-source');
  });
});
