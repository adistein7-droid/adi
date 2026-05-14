import { QABlockedError } from '../errors/map-to-exit-code.js';
import type { QAReport } from '../schemas/qa.js';

/**
 * Enforces FR26–FR27: Executor and Render MUST NOT run when QA status is `blocked`.
 * Warnings (`warning`) and clean (`pass`) both allow downstream stages.
 * [Story 5.3]
 */
export function assertExecutorAllowedByQA(qaReport: QAReport): void {
  if (qaReport.status === 'blocked') {
    throw new QABlockedError(qaReport);
  }
}
