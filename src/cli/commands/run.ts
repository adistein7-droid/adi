import type { Command } from 'commander';
import { loadOpenAIEnv, getRedactionList } from '../../config/env.js';
import { ConfigError, QABlockedError, mapErrorToExitCode } from '../../errors/map-to-exit-code.js';
import { Logger } from '../../logging/logger.js';
import { runPipeline } from '../../pipeline/run-pipeline.js';
import { renderFinalSummary } from '../../pipeline/render-final-summary.js';

/**
 * `adi_s run <input-dir>`
 *
 * Executes the full AI pipeline (Research → Content → QA → Executor → Render).
 * Local only — no Shopify calls. Use `adi_s push` to publish payloads.
 * [FR41, FR48–FR49, FR51–FR52, Story 8.1, Epic 8]
 */
export function registerRunCommand(program: Command): void {
  program
    .command('run')
    .description('Execute the full AI pipeline (local only, no Shopify)')
    .argument('<input-dir>', 'Path to the artist input directory')
    .option('--outputs-root <path>', 'Override the outputs root directory (default: ./outputs)')
    .action(async (inputDir: string, opts: { outputsRoot?: string }) => {
      const startedAt = Date.now();
      let logger: Logger | null = null;
      let exitCode = 1;
      let runResult: Awaited<ReturnType<typeof runPipeline>> | null = null;
      let qaReport = null;

      try {
        // Credential check before any work [Story 1.5, FR47]
        const env = loadOpenAIEnv();

        logger = new Logger(getRedactionList());
        logger.info('cli', 'Starting run', { inputDir });

        runResult = await runPipeline({
          inputDir,
          outputsRoot: opts.outputsRoot ?? 'outputs',
          openAIApiKey: env.OPENAI_API_KEY,
          model: env.ADI_S_MODEL,
          logger,
        });

        qaReport = runResult.qaReport;
        exitCode = runResult.exitCode;

        const summary = renderFinalSummary({
          artistSlug: runResult.artistSlug,
          runId: runResult.runId,
          runDir: runResult.runDir,
          qaReport,
          blockedReason: null,
          renderResult: runResult.renderResult,
          durationMs: Date.now() - startedAt,
          exitCode,
        });
        process.stdout.write(summary);
      } catch (err) {
        exitCode = mapErrorToExitCode(err);

        if (err instanceof QABlockedError) {
          // QA blocked — structured output, not an unexpected error
          qaReport = err.report;
          const summary = renderFinalSummary({
            artistSlug: runResult?.artistSlug ?? '(unknown)',
            runId: runResult?.runId ?? '(none)',
            runDir: runResult?.runDir ?? '.',
            qaReport,
            blockedReason: err.message,
            renderResult: null,
            durationMs: Date.now() - startedAt,
            exitCode: 2,
          });
          process.stdout.write(summary);
        } else if (err instanceof ConfigError) {
          console.error(err.message);
        } else {
          console.error('[adi_s] Unexpected error:', err instanceof Error ? err.message : err);
          if (process.env['ADI_S_DEBUG'] === '1' && err instanceof Error) {
            console.error(err.stack);
          }
        }
      }

      process.exit(exitCode);
    });
}
