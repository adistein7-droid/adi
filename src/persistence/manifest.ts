import { z } from 'zod/v4';
import { nullableOptional } from '../schemas/_helpers.js';

export const AgentExecutionSchema = z.object({
  agentName: z.string(),
  startedAt: z.string(),
  completedAt: z.string(),
  model: z.string(),
  status: z.enum(['success', 'failed']),
  outputFile: nullableOptional(z.string()),
  error: nullableOptional(z.string()),
});

export const RenderRecordSchema = z.object({
  renderId: z.string(),
  createdAt: z.string(),
  designMoodOverride: nullableOptional(z.string()),
  imageryOverride: nullableOptional(z.string()),
});

export const ManifestSchema = z.object({
  runId: z.string(),
  artistSlug: z.string(),
  schemaVersion: z.literal('1'),
  status: z.enum(['in_progress', 'completed', 'failed']),
  createdAt: z.string(),
  completedAt: nullableOptional(z.string()),
  exitCode: nullableOptional(z.number().int()),
  inputDigest: z.string(),
  model: z.string(),
  agentExecutions: z.array(AgentExecutionSchema),
  renders: z.array(RenderRecordSchema),
});

export type Manifest = z.infer<typeof ManifestSchema>;
export type AgentExecution = z.infer<typeof AgentExecutionSchema>;
