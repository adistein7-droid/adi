import { resolve } from 'node:path';
import type { Command } from 'commander';
import { mapErrorToExitCode, ConfigError } from '../../errors/map-to-exit-code.js';
import { PersistenceClient } from '../../persistence/client.js';
import { ManifestSchema } from '../../persistence/manifest.js';
import { runStandaloneRender } from '../../render/orchestrator.js';

/**
 * `adi_s render <run-dir> [--design-mood <text>] [--imagery-source <dir>]`
 *
 * Standalone render step: regenerates preview.html, lovable_prompt.md, and
 * lovable_references/ from a completed run dir without re-running any AI agents.
 * Override output goes to an append-only renders/<render_id>/ subdir. [Decision 5 #10, AR13]
 * [FR32, Story 6.4]
 */
export function registerRenderCommand(program: Command): void {
  program
    .command('render')
    .description('Regenerate preview + Lovable prompt from a completed run directory')
    .argument('<run-dir>', 'Path to an existing run output directory')
    .option(
      '--design-mood <text>',
      'Override the AI-generated mood recommendation for this render only',
    )
    .option(
      '--imagery-source <dir>',
      'Use images from this local directory instead of web-search candidates',
    )
    .option('--input-dir <path>', 'Path to the original artist input directory (for product images)')
    .action(
      async (
        runDir: string,
        opts: { designMood?: string; imagerySource?: string; inputDir?: string },
      ) => {
        try {
          const absRunDir = resolve(runDir);
          const persistence = new PersistenceClient(absRunDir);

          // Validate run dir has the required artifacts before starting [Decision 5 #12(d)]
          let manifest: import('../../persistence/manifest.js').Manifest;
          try {
            manifest = await persistence.readJson('manifest.json', ManifestSchema);
          } catch {
            throw new ConfigError('render', [
              `Run directory does not contain manifest.json: ${absRunDir}`,
              'Provide the path to a completed adi_s run directory.',
            ]);
          }

          const requiredFiles = ['shopify_payloads.json', 'research_report.json', 'content_package.json'];
          for (const file of requiredFiles) {
            if (!(await persistence.exists(file))) {
              throw new ConfigError('render', [
                `Run directory is missing ${file}: ${absRunDir}`,
                'Run must have completed successfully before render can be re-run.',
              ]);
            }
          }

          // Resolve inputDir — fall back to manifest.artistSlug-based heuristic if not provided
          const inputDir = opts.inputDir
            ? resolve(opts.inputDir)
            : resolve('inputs', manifest.artistSlug);

          console.log(`[adi_s] render: re-rendering from ${absRunDir}`);
          if (opts.designMood) {
            console.log(`[adi_s] render: design-mood override applied`);
          }
          if (opts.imagerySource) {
            console.log(`[adi_s] render: using local imagery source ${opts.imagerySource}`);
          }

          const result = await runStandaloneRender(persistence, {
            inputDir,
            designMoodOverride: opts.designMood,
            imagerySourceDir: opts.imagerySource,
          });

          if (result.warnings.length > 0) {
            for (const w of result.warnings) {
              console.warn(`[adi_s] warn: ${w}`);
            }
          }

          console.log(
            `[adi_s] render: complete → renders/${result.renderId}/ (${result.referenceImageCount} reference image(s))`,
          );
          process.exit(0);
        } catch (err) {
          if (err instanceof ConfigError) {
            console.error(err.message);
          } else {
            console.error('[adi_s] Unexpected error:', err instanceof Error ? err.message : err);
          }
          process.exit(mapErrorToExitCode(err));
        }
      },
    );
}
