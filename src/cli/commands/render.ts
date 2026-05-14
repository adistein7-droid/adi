import type { Command } from 'commander';
import { mapErrorToExitCode } from '../../errors/map-to-exit-code.js';

/**
 * `adi_s render <run-dir> [--design-mood <text>] [--imagery-source <dir>]`
 *
 * Standalone render step: regenerates preview.html, lovable_prompt.md, and
 * lovable_references/ from a completed run dir without re-running any AI agents.
 * Override output goes to an append-only renders/<render_id>/ subdir.
 * [FR32, Decision 5 #10]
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
    .action(async (runDir: string) => {
      try {
        // TODO (Batch 4+): implement render step — Epic 6
        console.log(`[adi_s] render: not yet implemented (run-dir: ${runDir})`);
        process.exit(0);
      } catch (err) {
        console.error('[adi_s] Unexpected error:', err instanceof Error ? err.message : err);
        process.exit(mapErrorToExitCode(err));
      }
    });
}
