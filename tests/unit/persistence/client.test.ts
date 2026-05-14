import { describe, it, expect } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod/v4';
import {
  PersistenceClient,
  generateRunId,
  buildRunDir,
  initRunDir,
  finalizeRunDir,
} from '../../../src/persistence/client.js';
import { ManifestSchema } from '../../../src/persistence/manifest.js';

async function makeTmpDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'adi_s-persist-test-'));
}

describe('PersistenceClient [Story 6.1, Decision 1.3]', () => {
  it('writeJson + readJson round-trips with schema validation', async () => {
    const dir = await makeTmpDir();
    const client = new PersistenceClient(dir);
    const Schema = z.object({ x: z.number() });

    await client.writeJson('data.json', { x: 42 }, Schema);
    const result = await client.readJson('data.json', Schema);
    expect(result.x).toBe(42);
    await rm(dir, { recursive: true });
  });

  it('writeJson throws when data does not match schema', async () => {
    const dir = await makeTmpDir();
    const client = new PersistenceClient(dir);
    const Schema = z.object({ x: z.number() });

    await expect(
      client.writeJson('data.json', { x: 'not-a-number' } as unknown as { x: number }, Schema),
    ).rejects.toThrow();
    await rm(dir, { recursive: true });
  });

  it('exists returns false for missing file', async () => {
    const dir = await makeTmpDir();
    const client = new PersistenceClient(dir);
    expect(await client.exists('nope.json')).toBe(false);
    await rm(dir, { recursive: true });
  });

  it('exists returns true after writeText', async () => {
    const dir = await makeTmpDir();
    const client = new PersistenceClient(dir);
    await client.writeText('hello.txt', 'world');
    expect(await client.exists('hello.txt')).toBe(true);
    await rm(dir, { recursive: true });
  });

  it('appendText accumulates content', async () => {
    const dir = await makeTmpDir();
    const client = new PersistenceClient(dir);
    await client.appendText('log.txt', 'line1\n');
    await client.appendText('log.txt', 'line2\n');
    const { readFile } = await import('node:fs/promises');
    const content = await readFile(join(dir, 'log.txt'), 'utf8');
    expect(content).toBe('line1\nline2\n');
    await rm(dir, { recursive: true });
  });
});

describe('Run directory lifecycle [Story 6.1, Decision 1.3 #6]', () => {
  it('generateRunId matches run_YYYYMMDD_HHMMSS_xxxx pattern', () => {
    const id = generateRunId();
    expect(id).toMatch(/^run_\d{8}_\d{6}_[0-9a-f]{4}$/);
  });

  it('buildRunDir produces correct path', () => {
    const path = buildRunDir('outputs', 'elena-voss', 'run_20260514_170000_ab12');
    expect(path.replace(/\\/g, '/')).toBe('outputs/elena-voss/run_20260514_170000_ab12');
  });

  it('initRunDir creates manifest.json with status in_progress', async () => {
    const base = await makeTmpDir();
    const runDir = join(base, 'elena-voss', 'run_test');
    const client = new PersistenceClient(runDir);

    await initRunDir(client, {
      runId: 'run_test',
      artistSlug: 'elena-voss',
      inputDigest: 'abc123',
      model: 'gpt-5.4',
    });

    const manifest = await client.readJson('manifest.json', ManifestSchema);
    expect(manifest.status).toBe('in_progress');
    expect(manifest.artistSlug).toBe('elena-voss');
    expect(manifest.agentExecutions).toHaveLength(0);
    await rm(base, { recursive: true });
  });

  it('finalizeRunDir sets status and exitCode', async () => {
    const base = await makeTmpDir();
    const runDir = join(base, 'elena-voss', 'run_finalize');
    const client = new PersistenceClient(runDir);

    await initRunDir(client, {
      runId: 'run_finalize',
      artistSlug: 'elena-voss',
      inputDigest: 'abc123',
      model: 'gpt-5.4',
    });
    await finalizeRunDir(client, 'completed', 0);

    const manifest = await client.readJson('manifest.json', ManifestSchema);
    expect(manifest.status).toBe('completed');
    expect(manifest.exitCode).toBe(0);
    expect(manifest.completedAt).toBeTruthy();
    await rm(base, { recursive: true });
  });

  it('recordAgentExecution appends to agentExecutions', async () => {
    const base = await makeTmpDir();
    const runDir = join(base, 'elena-voss', 'run_record');
    const client = new PersistenceClient(runDir);

    await initRunDir(client, {
      runId: 'run_record',
      artistSlug: 'elena-voss',
      inputDigest: 'abc123',
      model: 'gpt-5.4',
    });
    await client.recordAgentExecution(
      'research', '2026-01-01T00:00:00Z', '2026-01-01T00:01:00Z',
      'gpt-5.4', 'success', 'research_report.json', null,
    );

    const manifest = await client.readJson('manifest.json', ManifestSchema);
    expect(manifest.agentExecutions).toHaveLength(1);
    expect(manifest.agentExecutions[0].agentName).toBe('research');
    await rm(base, { recursive: true });
  });
});
