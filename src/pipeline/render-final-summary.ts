import type { QAReport } from '../schemas/qa.js';

/**
 * Input to renderFinalSummary — collects all end-of-run facts.
 * [Story 8.5, FR45, AR34]
 */
export interface FinalSummaryInput {
  artistSlug: string;
  runId: string;
  runDir: string;
  qaReport: QAReport | null;
  /** Set to the QABlockedError message when pipeline was blocked. */
  blockedReason: string | null;
  renderResult: { referenceImageCount: number; warnings: string[] } | null;
  /** Wall-clock duration of the run in milliseconds. */
  durationMs: number;
  /** Exit code that will be returned. */
  exitCode: number;
}

/**
 * Renders a human-readable review summary to stdout at the end of every `adi_s run`.
 * Mirrors the format described in architecture Decision 4 §"run_log.md Sample".
 * [Story 8.5, FR45, AR34]
 */
export function renderFinalSummary(input: FinalSummaryInput): string {
  const { artistSlug, runId, runDir, qaReport, blockedReason, renderResult, durationMs, exitCode } =
    input;

  const lines: string[] = [];
  const hr = '─'.repeat(52);

  // Header
  const status = exitCode === 0 ? '✓  Run Complete' : exitCode === 2 ? '✗  QA Blocked' : '✗  Run Failed';
  lines.push('');
  lines.push(hr);
  lines.push(`  adi_s — ${status}`);
  lines.push(hr);
  lines.push('');

  // Identity
  lines.push(`  Artist        ${artistSlug}`);
  lines.push(`  Run ID        ${runId}`);
  lines.push(`  Duration      ${formatDuration(durationMs)}`);
  lines.push('');

  // QA status block
  if (qaReport != null) {
    const qaIcon =
      qaReport.status === 'pass' ? '✓' : qaReport.status === 'warning' ? '⚠' : '✗';
    const warningCount = qaReport.findings.filter((f) => f.severity === 'warning').length;
    const blockCount = qaReport.findings.filter((f) => f.severity === 'block').length;
    lines.push(
      `  QA Status     ${qaIcon} ${qaReport.status}  (${warningCount} warning(s), ${blockCount} block(s))`,
    );

    if (qaReport.summary) {
      for (const summaryLine of wrapText(qaReport.summary, 60)) {
        lines.push(`                ${summaryLine}`);
      }
    }

    if (blockedReason != null || qaReport.status === 'blocked') {
      lines.push('');
      lines.push('  QA Issues:');
      for (const f of qaReport.findings) {
        const icon = f.severity === 'block' ? '✗' : '⚠';
        lines.push(`    ${icon} [${f.severity}] ${f.category} · ${f.target}`);
        for (const msgLine of wrapText(f.message, 56)) {
          lines.push(`      ${msgLine}`);
        }
        if (f.suggestedFix) {
          for (const fixLine of wrapText(`→ ${f.suggestedFix}`, 54)) {
            lines.push(`      ${fixLine}`);
          }
        }
      }
    } else if (qaReport.findings.length > 0) {
      // Warnings only — surface them without blocking
      lines.push('');
      lines.push('  Warnings (pipeline continued):');
      for (const f of qaReport.findings.filter((x) => x.severity === 'warning')) {
        lines.push(`    ⚠ ${f.category} · ${f.target}`);
        for (const msgLine of wrapText(f.message, 56)) {
          lines.push(`      ${msgLine}`);
        }
      }
    }
  } else if (exitCode !== 0) {
    lines.push(`  QA Status     (not reached)`);
  }

  lines.push('');

  // Output paths (only when run produced outputs)
  if (exitCode === 0) {
    lines.push('  Outputs:');
    const artifacts = [
      'shopify_payloads.json',
      'preview.html',
      'lovable_prompt.md',
      'lovable_references/',
      'run_log.md',
    ];
    for (const artifact of artifacts) {
      lines.push(`    ${runDir}/${artifact}`);
    }
    if (renderResult != null && renderResult.referenceImageCount > 0) {
      lines.push(`    (${renderResult.referenceImageCount} reference image(s) downloaded)`);
    }
    if (renderResult != null && renderResult.warnings.length > 0) {
      lines.push('');
      lines.push('  Render Warnings:');
      for (const w of renderResult.warnings) {
        lines.push(`    ⚠ ${w}`);
      }
    }
    lines.push('');
  }

  // Exit code footer
  lines.push(`  Exit code     ${exitCode}`);
  lines.push(hr);
  lines.push('');

  return lines.join('\n');
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  return `${m}m ${remS}s`;
}

function wrapText(text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (current.length + word.length + 1 > maxWidth && current.length > 0) {
      lines.push(current);
      current = word;
    } else {
      current = current.length === 0 ? word : `${current} ${word}`;
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}
