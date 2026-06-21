import type { AgentDescriptor } from '../runner/types.js';
import {
  PresentationInputSchema,
  PresentationBriefSchema,
} from '../schemas/presentation.js';
import type { PresentationInput, PresentationBrief } from '../schemas/presentation.js';

/**
 * Presentation Agent — UX/UI design brief for guzmmelier-site.
 * Runs after Research; consumes design-system.yaml + research report.
 * Outputs implementation spec for Cursor — does not write React or copy.
 * Methodology: BMAD UX (patterns → handoff).
 */
export const presentationAgent: AgentDescriptor<PresentationInput, PresentationBrief> = {
  name: 'presentation',
  inputSchema: PresentationInputSchema,
  outputSchema: PresentationBriefSchema,
  schemaName: 'presentation_brief',
  promptTemplatePath: 'prompts/presentation.md',
  outputFile: 'presentation_brief.json',
  tools: [{ type: 'web_search' }],
};
