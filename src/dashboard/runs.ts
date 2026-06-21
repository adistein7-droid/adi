import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Reads past AI pipeline runs from the `outputs/` tree so the dashboard can
 * show "how the agents worked" without spending any AI tokens. Each run lives
 * at `outputs/<artist>/run_<id>/` and contains the agent artifacts.
 */

export interface RunSummary {
  artist: string;
  runId: string;
  /** Path relative to outputsRoot, forward-slashed, e.g. "itzik-mevorah/run_123". */
  relPath: string;
  modifiedAt: string;
  /** Which known artifact files are present. */
  artifacts: string[];
  /** QA verdict if a qa_report.json with a recognizable status is present. */
  qaStatus: string | null;
}

const KNOWN_ARTIFACTS = [
  'research_report.json',
  'presentation_brief.json',
  'presentation-brief.md',
  'content_package.json',
  'qa_report.json',
  'shopify_payloads.json',
  'preview.html',
  'manifest.json',
  'run_log.md',
  'push_log.json',
];

async function safeReaddir(dir: string): Promise<string[]> {
  try {
    return await readdir(dir);
  } catch {
    return [];
  }
}

async function readQaStatus(runDir: string): Promise<string | null> {
  try {
    const raw = await readFile(join(runDir, 'qa_report.json'), 'utf8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const status =
      (parsed.status as string | undefined) ??
      (parsed.verdict as string | undefined) ??
      (typeof parsed.passed === 'boolean' ? (parsed.passed ? 'pass' : 'fail') : undefined);
    return status ?? null;
  } catch {
    return null;
  }
}

export async function listRuns(outputsRoot: string): Promise<RunSummary[]> {
  const runs: RunSummary[] = [];
  const artists = await safeReaddir(outputsRoot);

  for (const artist of artists) {
    if (artist.startsWith('_') || artist === 'dashboard' || artist === 'jun') continue;
    const artistDir = join(outputsRoot, artist);
    try {
      if (!(await stat(artistDir)).isDirectory()) continue;
    } catch {
      continue;
    }

    for (const entry of await safeReaddir(artistDir)) {
      if (!entry.startsWith('run_')) continue;
      const runDir = join(artistDir, entry);
      let modifiedMs = 0;
      try {
        const st = await stat(runDir);
        if (!st.isDirectory()) continue;
        modifiedMs = st.mtimeMs;
      } catch {
        continue;
      }

      const files = new Set(await safeReaddir(runDir));
      runs.push({
        artist,
        runId: entry,
        relPath: `${artist}/${entry}`,
        modifiedAt: new Date(modifiedMs).toISOString(),
        artifacts: KNOWN_ARTIFACTS.filter((f) => files.has(f)),
        qaStatus: files.has('qa_report.json') ? await readQaStatus(runDir) : null,
      });
    }
  }

  runs.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  return runs;
}

const TEXT_ARTIFACTS = new Set([
  'research_report.json',
  'presentation_brief.json',
  'presentation-brief.md',
  'content_package.json',
  'qa_report.json',
  'shopify_payloads.json',
  'manifest.json',
  'run_log.md',
  'push_log.json',
  'preview.html',
]);

const MAX_ARTIFACT_BYTES = 2_000_000;

/**
 * Reads one artifact file from a run, guarding against path traversal. Returns
 * the text content (truncated) or null if missing / not an allowed artifact.
 */
export async function readRunArtifact(
  outputsRoot: string,
  relPath: string,
  artifact: string,
): Promise<{ content: string; truncated: boolean } | null> {
  if (!TEXT_ARTIFACTS.has(artifact)) return null;
  if (relPath.includes('..') || artifact.includes('..') || artifact.includes('/')) return null;
  const segments = relPath.split('/');
  if (segments.length !== 2 || !segments[1].startsWith('run_')) return null;

  try {
    const full = join(outputsRoot, segments[0], segments[1], artifact);
    const raw = await readFile(full, 'utf8');
    if (raw.length > MAX_ARTIFACT_BYTES) {
      return { content: raw.slice(0, MAX_ARTIFACT_BYTES), truncated: true };
    }
    return { content: raw, truncated: false };
  } catch {
    return null;
  }
}
