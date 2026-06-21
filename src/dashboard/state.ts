import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/**
 * Tiny local state for the dashboard, persisted to
 * `outputs/dashboard/state.json`. Used to compute the "what happened while I
 * was away" feed by remembering the last time the operator opened the board and
 * a snapshot of the store at that moment. No credentials are stored here.
 */
export interface StoreSnapshot {
  takenAt: string;
  productCount: number;
  activeCount: number;
  draftCount: number;
  runCount: number;
  enhanceCount: number;
}

export interface DashboardState {
  /** ISO timestamp of the last time the operator marked the board "seen". */
  lastSeenAt: string | null;
  /** Store counts captured when the board was last marked seen. */
  lastSnapshot: StoreSnapshot | null;
}

const DEFAULT_STATE: DashboardState = { lastSeenAt: null, lastSnapshot: null };

function statePath(outputsRoot: string): string {
  return join(outputsRoot, 'dashboard', 'state.json');
}

export async function readDashboardState(outputsRoot: string): Promise<DashboardState> {
  try {
    const raw = await readFile(statePath(outputsRoot), 'utf8');
    const parsed = JSON.parse(raw) as Partial<DashboardState>;
    return { ...DEFAULT_STATE, ...parsed };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export async function writeDashboardState(
  outputsRoot: string,
  state: DashboardState,
): Promise<void> {
  const path = statePath(outputsRoot);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(state, null, 2), 'utf8');
}

/**
 * Marks the board seen "now", stores a fresh snapshot, and returns the previous
 * seen timestamp + snapshot so the caller can report what changed.
 */
export async function markSeen(
  outputsRoot: string,
  snapshot: StoreSnapshot | null,
): Promise<{ previous: string | null; previousSnapshot: StoreSnapshot | null }> {
  const current = await readDashboardState(outputsRoot);
  await writeDashboardState(outputsRoot, {
    lastSeenAt: new Date().toISOString(),
    lastSnapshot: snapshot ?? current.lastSnapshot,
  });
  return { previous: current.lastSeenAt, previousSnapshot: current.lastSnapshot };
}
