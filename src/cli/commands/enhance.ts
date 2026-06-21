import type { Command } from 'commander';
import OpenAI from 'openai';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { loadOpenAIEnv, loadShopifyEnv, getRedactionList } from '../../config/env.js';
import { ConfigError, mapErrorToExitCode } from '../../errors/map-to-exit-code.js';
import { Logger } from '../../logging/logger.js';
import { ShopifyClientImpl } from '../../shopify/client-impl.js';
import { loadBrandRules } from '../../config/brand-rules.js';
import { runEnhance } from '../../pipeline/run-enhance.js';
import { ArtistYamlSchema } from '../../schemas/input.js';

/**
 * `adi_s enhance [--collection <handle>] [--apply]`
 *
 * Improves EXISTING Shopify listings in the gallery/artist voice. Preview-first:
 * by default it only writes a review file (no Shopify changes). With `--apply`,
 * it updates each product and backs up the original description. [Headless spec §7]
 */
export function registerEnhanceCommand(program: Command): void {
  program
    .command('enhance')
    .description('Improve existing Shopify listings in the artist voice (preview-first)')
    .option('--collection <handle>', 'Limit to one collection handle (default: all products)')
    .option('--input-dir <path>', 'Artist input folder — loads founderNotes from artist.yaml for richer copy')
    .option('--apply', 'Write the improvements to Shopify (default: preview only)', false)
    .option('--outputs-root <path>', 'Override the outputs root directory (default: ./outputs)')
    .action(
      async (opts: { collection?: string; inputDir?: string; apply?: boolean; outputsRoot?: string }) => {
        const logger = new Logger(getRedactionList());
        let exitCode = 1;
        try {
          const openaiEnv = loadOpenAIEnv();
          const shopifyEnv = loadShopifyEnv();
          const brandRules = await loadBrandRules();
          const client = new ShopifyClientImpl(shopifyEnv);
          const openai = new OpenAI({ apiKey: openaiEnv.OPENAI_API_KEY });

          let artistFounderNotes: string | null = null;
          if (opts.inputDir) {
            const raw = await readFile(join(opts.inputDir, 'artist.yaml'), 'utf8');
            const parsed = ArtistYamlSchema.parse(parseYaml(raw));
            artistFounderNotes = parsed.founderNotes ?? null;
          }

          logger.info('enhance', 'Starting enhance', {
            scope: opts.collection ?? 'all',
            apply: String(Boolean(opts.apply)),
            inputDir: opts.inputDir ?? '',
          });

          const result = await runEnhance({
            client,
            openai,
            model: openaiEnv.ADI_S_MODEL,
            brandRules,
            logger,
            collectionHandle: opts.collection ?? null,
            artistFounderNotes,
            apply: Boolean(opts.apply),
            outputsRoot: opts.outputsRoot ?? 'outputs',
          });

          const lines = [
            '',
            `[adi_s] enhance ${opts.apply ? 'applied' : 'preview'} complete`,
            `  Products: ${result.items.length}`,
            opts.apply
              ? `  Applied:  ${result.appliedCount}`
              : '  (preview only — re-run with --apply to write to Shopify)',
            `  Review:   ${result.reviewPath}`,
            '',
          ];
          process.stdout.write(lines.join('\n'));
          exitCode = 0;
        } catch (err) {
          exitCode = mapErrorToExitCode(err);
          if (err instanceof ConfigError) {
            console.error(err.message);
          } else {
            console.error('[adi_s] Unexpected error:', err instanceof Error ? err.message : err);
          }
        }
        process.exit(exitCode);
      },
    );
}
