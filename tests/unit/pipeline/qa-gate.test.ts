import { describe, expect, it } from 'vitest';
import { QABlockedError } from '../../../src/errors/map-to-exit-code.js';
import { assertExecutorAllowedByQA } from '../../../src/pipeline/qa-gate.js';
import type { QAReport } from '../../../src/schemas/qa.js';

describe('assertExecutorAllowedByQA [Story 5.3]', () => {
  it('does not throw for pass', () => {
    const r: QAReport = {
      status: 'pass',
      findings: [],
      summary: 'All clear.',
    };
    expect(() => assertExecutorAllowedByQA(r)).not.toThrow();
  });

  it('does not throw for warning', () => {
    const r: QAReport = {
      status: 'warning',
      findings: [
        {
          target: 'generatedCopy.artistStory',
          category: 'tone',
          severity: 'warning',
          message: 'Slightly generic opening sentence.',
        },
      ],
      summary: 'Minor tone drift.',
    };
    expect(() => assertExecutorAllowedByQA(r)).not.toThrow();
  });

  it('throws QABlockedError for blocked', () => {
    const r: QAReport = {
      status: 'blocked',
      findings: [
        {
          target: 'generatedCopy.artistStory',
          category: 'fabrication',
          severity: 'block',
          message: 'Fabricated Royal Academy exhibition — not in verifiedFacts.',
        },
      ],
      summary: 'Biography fabrication.',
    };
    expect(() => assertExecutorAllowedByQA(r)).toThrow(QABlockedError);
  });
});
