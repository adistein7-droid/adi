import type { Command } from 'commander';
import { parseInputDir } from '../../input/parse-input-dir.js';
import { mapErrorToExitCode } from '../../errors/map-to-exit-code.js';

/**
 * `adi_s validate <input-dir>`
 *
 * Preflight check: parse and validate the input directory without spending AI tokens.
 * Same validation logic that `run` uses before starting the pipeline.
 * [FR43, FR46, Story 2.1–2.3]
 */
export function registerValidateCommand(program: Command): void {
  program
    .command('validate')
    .description('Validate an artist input directory (no AI tokens spent)')
    .argument('<input-dir>', 'Path to the artist input directory')
    .action(async (inputDir: string) => {
      try {
        const result = await parseInputDir(inputDir);

        if (!result.ok) {
          console.error('[adi_s] Validation failed:');
          for (const err of result.errors) {
            console.error(`  ✗ ${err.path}: ${err.message}`);
          }
          process.exit(1);
        }

        const { data } = result;
        console.log('[adi_s] Validation passed:');
        console.log(`  Artist : ${data.artistName} (${data.artistSlug})`);
        console.log(`  Products: ${data.products.length}`);
        for (const p of data.products) {
          console.log(`    - ${p.productSlug}: ${p.images.length} image(s) [${p.purchaseMode}]`);
        }
        if (data.collectionImagePath) {
          console.log(`  Collection image: ${data.collectionImagePath}`);
        }
        process.exit(0);
      } catch (err) {
        console.error('[adi_s] Unexpected error:', err instanceof Error ? err.message : err);
        process.exit(mapErrorToExitCode(err));
      }
    });
}
