import { zodTextFormat } from 'openai/helpers/zod';
import type { AgentDescriptor, RunContext } from './types.js';
import { AgentError } from '../errors/map-to-exit-code.js';
import { loadPrompt } from './prompts.js';
import { stripNulls } from './strip-nulls.js';

/**
 * Generic agent runner. Handles all scaffolding:
 *   1. Validate input against descriptor.inputSchema
 *   2. Load and interpolate the prompt template
 *   3. Call OpenAI Responses API with zodTextFormat structured output
 *   4. Handle refusal / null output / network failure → AgentError
 *   5. stripNulls on output (null → undefined for all consumers)
 *   6. Write output JSON atomically via PersistenceClient
 *   7. Record agent execution in manifest
 *
 * All four agents use this runner. Adding a new agent = new descriptor + schema + prompt.
 * [Decision 1.1 #1–#10]
 */
export async function runAgent<TIn extends Record<string, unknown>, TOut>(
  agent: AgentDescriptor<TIn, TOut>,
  input: TIn,
  ctx: RunContext,
): Promise<TOut> {
  agent.inputSchema.parse(input);

  const prompt = await loadPrompt(agent.promptTemplatePath, input);
  const model = ctx.config.models.default;
  const startedAt = new Date().toISOString();

  let rsp: Awaited<ReturnType<typeof ctx.openai.responses.parse>>;
  try {
    const requestParams: Parameters<typeof ctx.openai.responses.parse>[0] = {
      model,
      input: prompt,
      text: { format: zodTextFormat(agent.outputSchema, agent.schemaName) },
    };
    if (agent.tools && agent.tools.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (requestParams as any).tools = agent.tools;
    }
    rsp = await ctx.openai.responses.parse(requestParams);
  } catch (cause) {
    const completedAt = new Date().toISOString();
    await ctx.persistence.recordAgentExecution(
      agent.name, startedAt, completedAt, model, 'failed', null,
      cause instanceof Error ? cause.message : String(cause),
    );
    throw new AgentError(agent.name, 'network_or_sdk', cause instanceof Error ? cause : new Error(String(cause)));
  }

  const completedAt = new Date().toISOString();

  if (rsp.output_parsed == null) {
    await ctx.persistence.recordAgentExecution(
      agent.name, startedAt, completedAt, model, 'failed', null, 'no_parsed_output',
    );
    throw new AgentError(agent.name, 'no_parsed_output', new Error('output_parsed was null'));
  }

  const normalized = stripNulls(rsp.output_parsed) as TOut;

  await ctx.persistence.writeJson(agent.outputFile, normalized, agent.outputSchema);
  await ctx.persistence.recordAgentExecution(
    agent.name, startedAt, completedAt, model, 'success', agent.outputFile, null,
  );
  await ctx.persistence.appendText(
    'run_log.md',
    `[${completedAt}] ${agent.name}: completed → ${agent.outputFile}\n`,
  );

  return normalized;
}
