import { resolve } from 'node:path';
import type { Command } from 'commander';
import { mapErrorToExitCode, ConfigError } from '../../errors/map-to-exit-code.js';
import { PersistenceClient } from '../../persistence/client.js';
import { ManifestSchema } from '../../persistence/manifest.js';
import { runStandaloneRender } from '../../render/orchestrator.js';

/**
 * `adi_s render <run-dir> [--input-dir <path>]`
 *
 * Regenerates preview.html from a completed run dir without re-running AI agents.
 */
export function registerRenderCommand(program: Command): void {
  program
    .command('render')
    .description('Regenerate preview.html from a completed run directory')
    .argument('<run-dir>', 'Path to an existing run output directory')
    .option('--input-dir <path>', 'Path to the original artist input directory (for product images)')
    .action(async (runDir: string, opts: { inputDir?: string }) => {
      try {
        const absRunDir = resolve(runDir);
        const persistence = new PersistenceClient(absRunDir);

        let manifest: import('../../persistence/manifest.js').Manifest;
        try {
          manifest = await persistence.readJson('manifest.json', ManifestSchema);
        } catch {
          throw new ConfigError('render', [
            `Run directory does not contain manifest.json: ${absRunDir}`,
            'Provide the path to a completed adi_s run directory.',
          ]);
        }

        for (const file of ['shopify_payloads.json', 'content_package.json']) {
          if (!(await persistence.exists(file))) {
            throw new ConfigError('render', [
              `Run directory is missing ${file}: ${absRunDir}`,
              'Run must have completed successfully before render can be re-run.',
            ]);
          }
        }

        const inputDir = opts.inputDir
          ? resolve(opts.inputDir)
          : resolve('inputs', manifest.artistSlug);

        console.log(`[adi_s] render: re-rendering from ${absRunDir}`);

        const result = await runStandaloneRender(persistence, { inputDir });

        if (result.warnings.length > 0) {
          for (const w of result.warnings) {
            console.warn(`[adi_s] warn: ${w}`);
          }
        }

        console.log(`[adi_s] render: complete → renders/${result.renderId}/preview.html`);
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
