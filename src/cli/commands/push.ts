import { resolve } from 'node:path';
import type { Command } from 'commander';
import { loadShopifyEnv } from '../../config/env.js';
import { ConfigError, mapErrorToExitCode } from '../../errors/map-to-exit-code.js';
import { ShopifyClientImpl } from '../../shopify/client-impl.js';
import { pushPayloads } from '../../shopify/push-payloads.js';
import { Logger } from '../../logging/logger.js';
import { getRedactionList } from '../../config/env.js';

/**
 * `adi_s push <run-dir>`
 *
 * Pushes persisted payloads from a completed run directory to Shopify as draft products.
 * Idempotent — re-running is safe; already-created products are skipped via push_log.json.
 * [FR42, Decision 2, Story 7.5, Story 8.3]
 */
export function registerPushCommand(program: Command): void {
  program
    .command('push')
    .description('Push persisted payloads from a run directory to Shopify')
    .argument('<run-dir>', 'Path to the run output directory (e.g. outputs/elena-voss/run_...)')
    .option(
      '--input-dir <path>',
      'Artist input directory (default: inputs/<artist-slug> relative to cwd)',
    )
    .action(async (runDir: string, options: { inputDir?: string }) => {
      const logger = new Logger(getRedactionList());
      try {
        // Credential check before any Shopify calls [Story 1.5, Decision 2 #5]
        const env = loadShopifyEnv();

        const absRunDir = resolve(runDir);

        // Derive inputDir from artistSlug if not provided [Decision 2 pragmatic default]
        let inputDir: string;
        if (options.inputDir) {
          inputDir = resolve(options.inputDir);
        } else {
          // artistSlug lives in the run dir path: outputs/<slug>/<run-id>
          const parts = absRunDir.replace(/\\/g, '/').split('/');
          const runIdIndex = parts.findIndex((p) => p.startsWith('run_'));
          const slug = runIdIndex > 0 ? parts[runIdIndex - 1] : 'unknown';
          inputDir = resolve(`inputs/${slug}`);
        }

        logger.info('push', 'Starting push', { runDir: absRunDir, inputDir });

        const client = new ShopifyClientImpl(env);

        const result = await pushPayloads({ runDir: absRunDir, inputDir, client, logger });

        if (result.failed > 0) {
          logger.warn('push', `Push completed with failures`, {
            succeeded: String(result.succeeded),
            skipped: String(result.skipped),
            failed: String(result.failed),
            failedSlugs: result.failedSlugs.join(', '),
          });
          process.exit(3);
        }

        logger.info('push', 'Push succeeded', {
          succeeded: String(result.succeeded),
          skipped: String(result.skipped),
        });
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
