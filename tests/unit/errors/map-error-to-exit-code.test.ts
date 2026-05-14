import { describe, expect, it } from 'vitest';
import {
  AgentError,
  ConfigError,
  InputValidationError,
  mapErrorToExitCode,
  QABlockedError,
} from '../../../src/errors/map-to-exit-code.js';
import type { QAReport } from '../../../src/schemas/qa.js';

describe('mapErrorToExitCode [Story 5.3, FR46]', () => {
  it('returns 2 for QABlockedError', () => {
    const report: QAReport = {
      status: 'blocked',
      findings: [
        {
          target: 'generatedCopy.artistStory',
          category: 'fabrication',
          severity: 'block',
          message: 'Claim not in verifiedFacts.',
        },
      ],
      summary: 'Blocked due to fabrication.',
    };
    expect(mapErrorToExitCode(new QABlockedError(report))).toBe(2);
  });

  it('returns 1 for ConfigError, AgentError, InputValidationError, unknown', () => {
    expect(mapErrorToExitCode(new ConfigError('x', ['y']))).toBe(1);
    expect(mapErrorToExitCode(new AgentError('qa', 'network_or_sdk'))).toBe(1);
    expect(
      mapErrorToExitCode(
        new InputValidationError([{ path: 'a', message: 'b' }]),
      ),
    ).toBe(1);
    expect(mapErrorToExitCode(new Error('other'))).toBe(1);
  });
});

describe('QABlockedError message [FR25]', () => {
  it('includes actionable block finding lines', () => {
    const report: QAReport = {
      status: 'blocked',
      findings: [
        {
          target: 'generatedCopy.products[0].description',
          category: 'fabrication',
          severity: 'block',
          message: 'Invented exhibition history not present in verifiedFacts.',
        },
      ],
      summary: 'Fabrication detected in product copy.',
    };
    const err = new QABlockedError(report);
    expect(err.message).toContain('Fabrication detected');
    expect(err.message).toContain('generatedCopy.products[0].description');
    expect(err.message).toContain('Invented exhibition');
    expect(err.report).toBe(report);
  });
});
