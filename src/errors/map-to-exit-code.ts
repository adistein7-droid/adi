/**
 * Top-level error taxonomy → exit code mapping.
 * Single source of truth for all CLI exit code decisions.
 * [Decision 4 #7, AR27]
 *
 * Exit codes per PRD:
 *   0 — Success
 *   1 — Validation / config failure
 *   2 — QA blocked
 *   3 — Push failure
 */

import { QABlockedError } from './qa-blocked-error.js';

export { QABlockedError };

export class ConfigError extends Error {
  readonly kind = 'config';
  constructor(
    public readonly component: string,
    public readonly issues: string[],
  ) {
    super(`Configuration error in ${component}:\n${issues.map((i) => `  - ${i}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

export class AgentError extends Error {
  readonly kind = 'agent';
  constructor(
    public readonly agentName: string,
    public readonly errorKind:
      | 'no_parsed_output'
      | 'refusal'
      | 'validation_failed'
      | 'network_or_sdk'
      | 'config_missing',
    public readonly cause?: unknown,
  ) {
    const causeMsg = cause instanceof Error ? cause.message : cause != null ? String(cause) : null;
    const detail = causeMsg ? `\n  Cause: ${causeMsg}` : '';
    super(`Agent '${agentName}' failed with kind '${errorKind}'${detail}`);
    this.name = 'AgentError';
  }
}

export class InputValidationError extends Error {
  readonly kind = 'input_validation';
  constructor(public readonly errors: ValidationIssue[]) {
    const msg = errors.map((e) => `  - ${e.path}: ${e.message}`).join('\n');
    super(`Input validation failed:\n${msg}`);
    this.name = 'InputValidationError';
  }
}

export interface ValidationIssue {
  path: string;
  message: string;
}

/**
 * Maps a thrown error to a PRD-defined CLI exit code.
 * Unknown errors default to 1 (safe default per Decision 4 #8).
 */
export function mapErrorToExitCode(error: unknown): number {
  if (error instanceof QABlockedError) return 2;
  if (error instanceof ConfigError) return 1;
  if (error instanceof InputValidationError) return 1;
  if (error instanceof AgentError) return 1;
  return 1;
}
