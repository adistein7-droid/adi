import { describe, it, expect } from 'vitest';
import { renderFinalSummary } from '../../../src/pipeline/render-final-summary.js';
import type { FinalSummaryInput } from '../../../src/pipeline/render-final-summary.js';

const baseSummaryInput: FinalSummaryInput = {
  artistSlug: 'elena-voss',
  runId: 'run_20260514_181723_ab12',
  runDir: 'outputs/elena-voss/run_20260514_181723_ab12',
  qaReport: {
    status: 'pass',
    findings: [],
    summary: 'All evaluations passed.',
  },
  blockedReason: null,
  renderResult: { referenceImageCount: 2, warnings: [] },
  durationMs: 85_000,
  exitCode: 0,
};

describe('renderFinalSummary [Story 8.5, FR45]', () => {
  it('includes artist slug and run ID', () => {
    const output = renderFinalSummary(baseSummaryInput);
    expect(output).toContain('elena-voss');
    expect(output).toContain('run_20260514_181723_ab12');
  });

  it('shows Run Complete for exit code 0', () => {
    const output = renderFinalSummary(baseSummaryInput);
    expect(output).toContain('Run Complete');
  });

  it('shows QA Blocked for exit code 2', () => {
    const output = renderFinalSummary({
      ...baseSummaryInput,
      qaReport: {
        status: 'blocked',
        findings: [
          {
            target: 'generatedCopy.products[0].description',
            category: 'fabrication',
            severity: 'block',
            message: 'Invented exhibition not in verifiedFacts.',
            suggestedFix: 'Remove the exhibition claim.',
          },
        ],
        summary: 'Content fabrication detected.',
      },
      blockedReason: 'QA blocked: Content fabrication detected.',
      exitCode: 2,
    });
    expect(output).toContain('QA Blocked');
    expect(output).toContain('blocked');
  });

  it('includes output paths when exit code is 0', () => {
    const output = renderFinalSummary(baseSummaryInput);
    expect(output).toContain('shopify_payloads.json');
    expect(output).toContain('preview.html');
    expect(output).toContain('lovable_prompt.md');
  });

  it('does NOT include output paths when QA blocked', () => {
    const output = renderFinalSummary({
      ...baseSummaryInput,
      exitCode: 2,
      blockedReason: 'blocked',
    });
    expect(output).not.toContain('shopify_payloads.json');
  });

  it('shows QA status with pass/warn/blocked counts', () => {
    const output = renderFinalSummary(baseSummaryInput);
    expect(output).toContain('pass');
    expect(output).toContain('0 warning(s)');
  });

  it('surfaces warnings in summary without blocking', () => {
    const output = renderFinalSummary({
      ...baseSummaryInput,
      qaReport: {
        status: 'warning',
        findings: [
          {
            target: 'generatedCopy.artistStory',
            category: 'tone',
            severity: 'warning',
            message: 'Phrase too informal for gallery voice.',
            suggestedFix: null,
          },
        ],
        summary: 'Minor tone issues, pipeline continued.',
      },
      exitCode: 0,
    });
    expect(output).toContain('warning');
    expect(output).toContain('Phrase too informal');
    expect(output).toContain('Run Complete'); // not blocked
  });

  it('includes reference image count', () => {
    const output = renderFinalSummary(baseSummaryInput);
    expect(output).toContain('2 reference image(s)');
  });

  it('shows render warnings when present', () => {
    const output = renderFinalSummary({
      ...baseSummaryInput,
      renderResult: {
        referenceImageCount: 1,
        warnings: ['Candidate skipped: HTTP 403'],
      },
    });
    expect(output).toContain('Candidate skipped: HTTP 403');
  });

  it('formats duration in human-readable form', () => {
    const output = renderFinalSummary({ ...baseSummaryInput, durationMs: 85_000 });
    expect(output).toContain('1m 25s');
  });

  it('shows exit code in footer', () => {
    const output = renderFinalSummary(baseSummaryInput);
    expect(output).toContain('Exit code     0');
  });

  it('shows exit code 2 for QA blocked', () => {
    const output = renderFinalSummary({
      ...baseSummaryInput,
      exitCode: 2,
      blockedReason: 'blocked',
    });
    expect(output).toContain('Exit code     2');
  });
});
