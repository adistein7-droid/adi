import type { Command } from 'commander';
import { loadShopifyEnv } from '../../config/env.js';
import { ConfigError, mapErrorToExitCode } from '../../errors/map-to-exit-code.js';

/**
 * `adi_s push <run-dir>`
 *
 * Pushes persisted payloads from a completed run directory to Shopify as draft products.
 * Idempotent — re-running is safe; already-created products are skipped.
 * [FR42, Decision 2]
 */
export function registerPushCommand(program: Command): void {
  program
    .command('push')
    .description('Push persisted payloads from a run directory to Shopify')
    .argument('<run-dir>', 'Path to the run output directory (e.g. outputs/elena-voss/run_...)')
    .action(async (runDir: string) => {
      try {
        // Credential check before any Shopify calls [Story 1.5]
        loadShopifyEnv();

        // TODO (Batch 5+): implement Shopify push — Epic 7
        console.log(`[adi_s] push: not yet implemented (run-dir: ${runDir})`);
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
