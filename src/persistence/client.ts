import { readFile, writeFile, rename, mkdir, access } from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import { join, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { z } from 'zod/v4';
import { ManifestSchema, type Manifest } from './manifest.js';

/**
 * Atomic, schema-validated persistence layer for a single run directory.
 * All writes go through this client — never call fs.writeFile directly
 * from agent or runner code. [Decision 1.3, AR11–AR14]
 *
 * Every writeJson validates against the provided Zod schema before writing.
 * Every readJson validates after reading. Schema drift surfaces immediately
 * at the boundary, not deep inside an agent.
 *
 * All file writes are atomic: write to `.tmp`, then rename into place.
 * Rename is atomic on POSIX and on Windows (same drive).
 */
export class PersistenceClient {
  constructor(private readonly runDir: string) {}

  get dir(): string {
    return this.runDir;
  }

  async writeJson<T>(filename: string, data: T, schema: z.ZodType<T>): Promise<void> {
    schema.parse(data);
    const dest = join(this.runDir, filename);
    await mkdir(dirname(dest), { recursive: true });
    const tmp = `${dest}.${randomBytes(4).toString('hex')}.tmp`;
    await writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
    await rename(tmp, dest);
  }

  async readJson<T>(filename: string, schema: z.ZodType<T>): Promise<T> {
    const src = join(this.runDir, filename);
    const raw = await readFile(src, 'utf8');
    return schema.parse(JSON.parse(raw)) as T;
  }

  async writeText(filename: string, content: string): Promise<void> {
    const dest = join(this.runDir, filename);
    await mkdir(dirname(dest), { recursive: true });
    const tmp = `${dest}.${randomBytes(4).toString('hex')}.tmp`;
    await writeFile(tmp, content, 'utf8');
    await rename(tmp, dest);
  }

  async writeBinary(filename: string, data: Buffer): Promise<void> {
    const dest = join(this.runDir, filename);
    await mkdir(dirname(dest), { recursive: true });
    const tmp = `${dest}.${randomBytes(4).toString('hex')}.tmp`;
    await writeFile(tmp, data);
    await rename(tmp, dest);
  }

  async appendText(filename: string, content: string): Promise<void> {
    const dest = join(this.runDir, filename);
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, content, { encoding: 'utf8', flag: 'a' });
  }

  async exists(filename: string): Promise<boolean> {
    try {
      await access(join(this.runDir, filename), fsConstants.F_OK);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Read, transform, validate, and atomically write manifest.json.
   * Agents never construct a manifest themselves — they call this helper.
   */
  async updateManifest(updater: (m: Manifest) => Manifest): Promise<void> {
    const current = await this.readJson('manifest.json', ManifestSchema);
    const updated = updater(current);
    await this.writeJson('manifest.json', updated, ManifestSchema);
  }

  /** Append one agent execution record to manifest.agentExecutions. */
  async recordAgentExecution(
    agentName: string,
    startedAt: string,
    completedAt: string,
    model: string,
    status: 'success' | 'failed',
    outputFile: string | null,
    error: string | null,
  ): Promise<void> {
    await this.updateManifest((m) => ({
      ...m,
      agentExecutions: [
        ...m.agentExecutions,
        { agentName, startedAt, completedAt, model, status, outputFile, error },
      ],
    }));
  }
}

/** Generate a unique run ID: run_YYYYMMDD_HHMMSS_xxxx */
export function generateRunId(): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replace(/-/g, '');
  const time = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const rand = randomBytes(2).toString('hex');
  return `run_${date}_${time}_${rand}`;
}

/** Build the run directory path for a given artist slug and run ID. */
export function buildRunDir(outputsRoot: string, artistSlug: string, runId: string): string {
  return join(outputsRoot, artistSlug, runId);
}

/** Create the run directory and write the initial manifest.json. */
export async function initRunDir(
  persistence: PersistenceClient,
  opts: {
    runId: string;
    artistSlug: string;
    inputDigest: string;
    model: string;
  },
): Promise<void> {
  await mkdir(persistence.dir, { recursive: true });
  const manifest: Manifest = {
    runId: opts.runId,
    artistSlug: opts.artistSlug,
    schemaVersion: '1',
    status: 'in_progress',
    createdAt: new Date().toISOString(),
    completedAt: null,
    exitCode: null,
    inputDigest: opts.inputDigest,
    model: opts.model,
    agentExecutions: [],
    renders: [],
  };
  await persistence.writeJson('manifest.json', manifest, ManifestSchema);
}

/** Finalize the manifest at end of run. */
export async function finalizeRunDir(
  persistence: PersistenceClient,
  status: 'completed' | 'failed',
  exitCode: number,
): Promise<void> {
  await persistence.updateManifest((m) => ({
    ...m,
    status,
    completedAt: new Date().toISOString(),
    exitCode,
  }));
}
