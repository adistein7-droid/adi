import type { AgentDescriptor } from '../runner/types.js';
import { ContentInputSchema, ContentPackageSchema } from '../schemas/content.js';
import type { ContentInput, ContentPackage } from '../schemas/content.js';

/**
 * Content Agent descriptor.
 * No web_search — works only from Research output and founder input.
 * All factual claims must trace to factSources.verifiedFacts.
 * [Decision 1.1 amendment, FR13–FR19]
 */
export const contentAgent: AgentDescriptor<ContentInput, ContentPackage> = {
  name: 'content',
  inputSchema: ContentInputSchema,
  outputSchema: ContentPackageSchema,
  schemaName: 'content_package',
  promptTemplatePath: 'prompts/content.md',
  outputFile: 'content_package.json',
};
