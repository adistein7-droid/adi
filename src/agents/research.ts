import type { AgentDescriptor } from '../runner/types.js';
import { ResearchInputSchema, ResearchReportSchema } from '../schemas/research.js';
import type { ResearchInput, ResearchReport } from '../schemas/research.js';

/**
 * Research Agent descriptor.
 * Uses OpenAI's built-in `web_search` tool so the model can ground its analysis
 * in live public data (artist's social links, exhibition pages, press coverage).
 * [Decision 1.1 amendment #12, FR7–FR11]
 */
export const researchAgent: AgentDescriptor<ResearchInput, ResearchReport> = {
  name: 'research',
  inputSchema: ResearchInputSchema,
  outputSchema: ResearchReportSchema,
  schemaName: 'research_report',
  promptTemplatePath: 'prompts/research.md',
  outputFile: 'research_report.json',
  tools: [{ type: 'web_search' }],
};
