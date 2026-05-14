import type { Command } from 'commander';
import { loadOpenAIEnv } from '../../config/env.js';
import { ConfigError, mapErrorToExitCode } from '../../errors/map-to-exit-code.js';

/**
 * `adi_s run <input-dir>`
 *
 * Executes the full AI pipeline (Research → Content → QA → Executor → Render).
 * Local only — no Shopify calls. Use `adi_s push` to publish payloads.
 * [FR41, FR48–FR49, FR51–FR52]
 */
export function registerRunCommand(program: Command): void {
  program
    .command('run')
    .description('Execute the full AI pipeline (local only, no Shopify)')
    .argument('<input-dir>', 'Path to the artist input directory')
    .option('--outputs-root <path>', 'Override the outputs root directory (default: ./outputs)')
    .action(async (inputDir: string) => {
      try {
        // Credential check before any work [Story 1.5, FR47]
        loadOpenAIEnv();

        // TODO (Batch 2+): implement full pipeline — Epics 3–6
        console.log(`[adi_s] run: not yet implemented (input-dir: ${inputDir})`);
        process.exit(0);
      } catch (err) {
        if (err instanceof ConfigError) {
          console.error(err.message);
        } else {
          console.error('[adi_s] Unexpected error:', err instanceof Error ? err.message : err);
        }
        process.exit(mapErrorToExitCode(err));
      }
    });
}
