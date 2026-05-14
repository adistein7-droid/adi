import type { QAReport } from '../schemas/qa.js';

/**
 * QA Agent returned `blocked`. Not a model/SDK failure — pipeline must halt
 * before Executor and exit with code 2. [FR26, FR46, AR27, Story 5.3]
 */
export class QABlockedError extends Error {
  readonly kind = 'qa_blocked' as const;

  constructor(
    public readonly report: QAReport,
    message?: string,
  ) {
    super(message ?? QABlockedError.formatMessage(report));
    this.name = 'QABlockedError';
  }

  static formatMessage(report: QAReport): string {
    const blocks = report.findings.filter((f) => f.severity === 'block');
    const lines = blocks.map((f) => `  - [${f.category}] ${f.target}: ${f.message}`);
    const head = `QA blocked: ${report.summary}`;
    return lines.length > 0 ? `${head}\n${lines.join('\n')}` : head;
  }
}
