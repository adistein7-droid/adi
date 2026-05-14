import type { AgentDescriptor } from '../runner/types.js';
import { QAInputSchema, QAReportSchema } from '../schemas/qa.js';
import type { QAInput, QAReport } from '../schemas/qa.js';

/**
 * QA Agent descriptor.
 * Evaluates generated copy against brand rules and fact boundaries.
 * No web_search — all evaluation is structural against provided inputs.
 * [Decision 1.4, FR20–FR27]
 */
export const qaAgent: AgentDescriptor<QAInput, QAReport> = {
  name: 'qa',
  inputSchema: QAInputSchema,
  outputSchema: QAReportSchema,
  schemaName: 'qa_report',
  promptTemplatePath: 'prompts/qa.md',
  outputFile: 'qa_report.json',
};
