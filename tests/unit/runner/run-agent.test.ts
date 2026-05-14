import { describe, it, expect, vi, beforeEach } from 'vitest';
import { z } from 'zod/v4';
import { runAgent } from '../../../src/runner/run-agent.js';
import { AgentError } from '../../../src/errors/map-to-exit-code.js';
import { clearPromptCache } from '../../../src/runner/prompts.js';
import type { AgentDescriptor, RunContext } from '../../../src/runner/types.js';
import type { PersistenceClient } from '../../../src/persistence/client.js';

const InputSchema = z.object({ name: z.string() });
const OutputSchema = z.object({ result: z.string() });
type In = z.infer<typeof InputSchema>;
type Out = z.infer<typeof OutputSchema>;

const testDescriptor: AgentDescriptor<In, Out> = {
  name: 'test_agent',
  inputSchema: InputSchema,
  outputSchema: OutputSchema,
  schemaName: 'test_output',
  promptTemplatePath: 'prompts/research.md',
  outputFile: 'test_output.json',
};

function makeMockPersistence(): PersistenceClient {
  return {
    dir: '/tmp/test-run',
    writeJson: vi.fn().mockResolvedValue(undefined),
    readJson: vi.fn(),
    writeText: vi.fn().mockResolvedValue(undefined),
    appendText: vi.fn().mockResolvedValue(undefined),
    exists: vi.fn().mockResolvedValue(false),
    updateManifest: vi.fn().mockResolvedValue(undefined),
    recordAgentExecution: vi.fn().mockResolvedValue(undefined),
  } as unknown as PersistenceClient;
}

function makeCtx(
  outputParsed: Out | null,
  shouldThrow = false,
): RunContext {
  const mockParse = shouldThrow
    ? vi.fn().mockRejectedValue(new Error('network error'))
    : vi.fn().mockResolvedValue({ output_parsed: outputParsed });

  return {
    runId: 'run_test',
    artistSlug: 'test-artist',
    openai: { responses: { parse: mockParse } } as unknown as RunContext['openai'],
    persistence: makeMockPersistence(),
    config: { models: { default: 'gpt-5.4' }, outputsRoot: 'outputs' },
  };
}

describe('runAgent [Story 3.2, Decision 1.1 #1–#10]', () => {
  beforeEach(() => {
    clearPromptCache();
  });

  it('returns parsed output and writes to persistence', async () => {
    const ctx = makeCtx({ result: 'hello' });
    const out = await runAgent(testDescriptor, { name: 'Elena' }, ctx);
    expect(out.result).toBe('hello');
    expect(ctx.persistence.writeJson).toHaveBeenCalledWith(
      'test_output.json',
      expect.objectContaining({ result: 'hello' }),
      OutputSchema,
    );
  });

  it('records agent execution in manifest on success', async () => {
    const ctx = makeCtx({ result: 'ok' });
    await runAgent(testDescriptor, { name: 'Elena' }, ctx);
    expect(ctx.persistence.recordAgentExecution).toHaveBeenCalledWith(
      'test_agent',
      expect.any(String),
      expect.any(String),
      'gpt-5.4',
      'success',
      'test_output.json',
      null,
    );
  });

  it('throws AgentError(no_parsed_output) when output_parsed is null', async () => {
    const ctx = makeCtx(null);
    await expect(runAgent(testDescriptor, { name: 'Elena' }, ctx)).rejects.toThrow(AgentError);
    await expect(runAgent(testDescriptor, { name: 'Elena' }, ctx)).rejects.toMatchObject({
      errorKind: 'no_parsed_output',
    });
  });

  it('throws AgentError(network_or_sdk) on OpenAI SDK error', async () => {
    const ctx = makeCtx(null, true);
    await expect(runAgent(testDescriptor, { name: 'Elena' }, ctx)).rejects.toThrow(AgentError);
    await expect(runAgent(testDescriptor, { name: 'Elena' }, ctx)).rejects.toMatchObject({
      errorKind: 'network_or_sdk',
    });
  });

  it('records failed execution in manifest on network error', async () => {
    const ctx = makeCtx(null, true);
    try { await runAgent(testDescriptor, { name: 'Elena' }, ctx); } catch { /* expected */ }
    expect(ctx.persistence.recordAgentExecution).toHaveBeenCalledWith(
      'test_agent',
      expect.any(String),
      expect.any(String),
      'gpt-5.4',
      'failed',
      null,
      expect.stringContaining('network error'),
    );
  });

  it('validates input against inputSchema before calling OpenAI', async () => {
    const ctx = makeCtx({ result: 'ok' });
    await expect(
      runAgent(testDescriptor, { name: 123 as unknown as string }, ctx),
    ).rejects.toThrow();
    expect(ctx.openai.responses.parse).not.toHaveBeenCalled();
  });

  it('passes tools array to OpenAI when descriptor has tools', async () => {
    const ctx = makeCtx({ result: 'ok' });
    const descriptorWithTools: AgentDescriptor<In, Out> = {
      ...testDescriptor,
      tools: [{ type: 'web_search' }],
    };
    await runAgent(descriptorWithTools, { name: 'Elena' }, ctx);
    expect(ctx.openai.responses.parse).toHaveBeenCalledWith(
      expect.objectContaining({ tools: [{ type: 'web_search' }] }),
    );
  });

  it('does NOT pass tools when descriptor has no tools field', async () => {
    const ctx = makeCtx({ result: 'ok' });
    await runAgent(testDescriptor, { name: 'Elena' }, ctx);
    const callArg = (ctx.openai.responses.parse as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(callArg.tools).toBeUndefined();
  });

  it('appends to run_log.md on success', async () => {
    const ctx = makeCtx({ result: 'ok' });
    await runAgent(testDescriptor, { name: 'Elena' }, ctx);
    expect(ctx.persistence.appendText).toHaveBeenCalledWith(
      'run_log.md',
      expect.stringContaining('test_agent'),
    );
  });
});
