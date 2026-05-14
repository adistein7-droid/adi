import { z } from 'zod/v4';
import type OpenAI from 'openai';
import type { PersistenceClient } from '../persistence/client.js';

/** Minimal config carried in the run context. */
export interface RunConfig {
  models: {
    default: string;
  };
  outputsRoot: string;
}

/**
 * Threading context passed to every agent runner call.
 * Carries injected dependencies so agents are independently testable
 * by substituting stubs for openai and persistence. [Decision 1.1 #1, Decision 1.3]
 */
export interface RunContext {
  runId: string;
  artistSlug: string;
  openai: Pick<OpenAI, 'responses'>;
  persistence: PersistenceClient;
  config: RunConfig;
}

/**
 * Descriptor for a single AI agent. Plain object — no classes.
 * One descriptor per agent; the generic `runAgent` function handles scaffolding.
 * [Decision 1.1 #1, anatomy at Decision 1.1 §"Anatomy of an Agent"]
 */
export interface AgentDescriptor<TIn, TOut> {
  /** Canonical agent name. Flows through descriptor, schema name, output filename. */
  name: string;
  /** Validates agent input before the OpenAI call. */
  inputSchema: z.ZodType<TIn>;
  /** Validates model output via zodTextFormat. */
  outputSchema: z.ZodType<TOut>;
  /** Snake_case name passed to zodTextFormat. Must match agent name convention. */
  schemaName: string;
  /** Path to the prompt template file, relative to project root. */
  promptTemplatePath: string;
  /** Filename written into the run directory. */
  outputFile: string;
  /**
   * Optional built-in OpenAI tools (e.g. `[{ type: 'web_search' }]`).
   * Only Research sets this. [Decision 1.1 amendment #12]
   */
  tools?: Array<{ type: string }>;
}
