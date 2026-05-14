import type { AgentDescriptor } from '../runner/types.js';
import { ExecutorInputSchema, ShopifyPayloadsSchema } from '../schemas/shopify.js';
import type { ExecutorInput, ShopifyPayloads } from '../schemas/shopify.js';

/**
 * Executor Agent descriptor.
 * Transforms the QA-approved ContentPackage into locally-persisted Shopify payloads.
 * No web_search — mechanical field-mapping from structured inputs.
 * No Shopify API calls — all output is local JSON consumed by `adi_s push`.
 * [Decision 1.1, FR28, AR9]
 */
export const executorAgent: AgentDescriptor<ExecutorInput, ShopifyPayloads> = {
  name: 'executor',
  inputSchema: ExecutorInputSchema,
  outputSchema: ShopifyPayloadsSchema,
  schemaName: 'shopify_payloads',
  promptTemplatePath: 'prompts/executor.md',
  outputFile: 'shopify_payloads.json',
};
