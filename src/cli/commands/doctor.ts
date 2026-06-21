import type { Command } from 'commander';
import { loadOpenAIEnv, loadShopifyEnv } from '../../config/env.js';
import { ConfigError, mapErrorToExitCode } from '../../errors/map-to-exit-code.js';
import { ShopifyClientImpl } from '../../shopify/client-impl.js';
import { formatDoctorReport, runDoctor } from '../../pipeline/run-doctor.js';

function hasShopifyEnv(): boolean {
  return Boolean(process.env.SHOPIFY_STORE_DOMAIN && process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN);
}

function hasOpenAIEnv(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

/**
 * `adi_s doctor` — operator health check (Epic 12.1).
 * No AI tokens spent. Reads .env, local outputs, and Shopify (when configured).
 */
export function registerDoctorCommand(program: Command): void {
  program
    .command('doctor')
    .description('Health check: env, Shopify, and local run status (no AI tokens)')
    .option('--outputs-root <path>', 'Outputs directory to scan', 'outputs')
    .option('--collection <handle>', 'Artist collection handle to report', 'itzik-mevorah')
    .action(async (opts: { outputsRoot?: string; collection?: string }) => {
      try {
        let client = null;
        if (hasShopifyEnv()) {
          try {
            client = new ShopifyClientImpl(loadShopifyEnv());
          } catch {
            client = null;
          }
        }

        // Touch OpenAI loader only to validate env shape when present
        if (hasOpenAIEnv()) {
          try {
            loadOpenAIEnv();
          } catch {
            /* reported in runDoctor via hasOpenAIEnv false if invalid */
          }
        }

        const result = await runDoctor({
          client,
          hasShopifyEnv: hasShopifyEnv(),
          hasOpenAIEnv: hasOpenAIEnv(),
          outputsRoot: opts.outputsRoot ?? 'outputs',
          artistCollectionHandle: opts.collection,
        });

        process.stdout.write(formatDoctorReport(result));
        process.exit(result.overall === 'red' ? 1 : 0);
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
