import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { ShopifyClient } from '../shopify/client.js';
import type { JunOrderSummary } from '../schemas/jun-orders.js';
import type { StoreSnapshot } from './state.js';
import { listRuns } from './runs.js';

/**
 * Builds the "while you were away" activity feed. Unlike a raw orders list,
 * this aggregates everything meaningful that changed since the last visit —
 * orders, pipeline runs, enhance previews, and store-count deltas — so the feed
 * is useful even for a brand-new store with zero orders.
 */

export interface ActivityItem {
  at: string;
  kind: 'order' | 'run' | 'enhance' | 'delta';
  title: string;
  detail: string;
}

export interface FeedDelta {
  label: string;
  from: number;
  to: number;
}

export interface FeedResult {
  items: ActivityItem[];
  newOrders: JunOrderSummary[];
  newOrderCount: number;
  deltas: FeedDelta[];
  quiet: boolean;
}

async function countEnhancePreviews(outputsRoot: string): Promise<number> {
  try {
    const entries = await readdir(join(outputsRoot, '_enhance'));
    return entries.filter((e) => e.endsWith('.md')).length;
  } catch {
    return 0;
  }
}

async function listEnhancePreviews(outputsRoot: string): Promise<Array<{ name: string; at: string }>> {
  const dir = join(outputsRoot, '_enhance');
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return [];
  }
  const out: Array<{ name: string; at: string }> = [];
  for (const name of entries) {
    if (!name.endsWith('.md')) continue;
    try {
      const st = await stat(join(dir, name));
      out.push({ name, at: new Date(st.mtimeMs).toISOString() });
    } catch {
      /* skip */
    }
  }
  return out;
}

export async function computeSnapshot(
  client: ShopifyClient | null,
  outputsRoot: string,
): Promise<StoreSnapshot> {
  let productCount = 0;
  let activeCount = 0;
  let draftCount = 0;
  if (client) {
    try {
      const products = await client.listAllProducts();
      productCount = products.length;
      activeCount = products.filter((p) => p.status === 'ACTIVE').length;
      draftCount = products.filter((p) => p.status === 'DRAFT').length;
    } catch {
      /* leave zeros */
    }
  }
  const runs = await listRuns(outputsRoot);
  const enhanceCount = await countEnhancePreviews(outputsRoot);
  return {
    takenAt: new Date().toISOString(),
    productCount,
    activeCount,
    draftCount,
    runCount: runs.length,
    enhanceCount,
  };
}

export interface BuildFeedOptions {
  client: ShopifyClient | null;
  outputsRoot: string;
  lastSeenAt: string | null;
  lastSnapshot: StoreSnapshot | null;
  currentSnapshot: StoreSnapshot;
}

export async function buildFeed(opts: BuildFeedOptions): Promise<FeedResult> {
  const since = opts.lastSeenAt ? new Date(opts.lastSeenAt).getTime() : 0;
  const items: ActivityItem[] = [];

  let newOrders: JunOrderSummary[] = [];
  if (opts.client) {
    try {
      const orders = await opts.client.listRecentOrders(50);
      newOrders = orders.filter((o) => new Date(o.createdAt).getTime() > since);
      for (const o of newOrders) {
        items.push({
          at: o.createdAt,
          kind: 'order',
          title: `New order ${o.name} — ${o.currencyCode} ${o.totalAmount}`,
          detail: (o.customerName || o.customerEmail || 'Guest') + ' · ' + o.lineItemTitles.join(', '),
        });
      }
    } catch {
      newOrders = [];
    }
  }

  for (const run of await listRuns(opts.outputsRoot)) {
    if (new Date(run.modifiedAt).getTime() > since) {
      items.push({
        at: run.modifiedAt,
        kind: 'run',
        title: `Pipeline run finished — ${run.artist}`,
        detail: run.runId + (run.qaStatus ? ' · QA: ' + run.qaStatus : ''),
      });
    }
  }

  for (const enh of await listEnhancePreviews(opts.outputsRoot)) {
    if (new Date(enh.at).getTime() > since) {
      items.push({
        at: enh.at,
        kind: 'enhance',
        title: 'Enhance preview generated',
        detail: enh.name,
      });
    }
  }

  const deltas: FeedDelta[] = [];
  const prev = opts.lastSnapshot;
  const cur = opts.currentSnapshot;
  if (prev) {
    const pairs: Array<[string, number, number]> = [
      ['Products', prev.productCount, cur.productCount],
      ['Live (active)', prev.activeCount, cur.activeCount],
      ['Drafts', prev.draftCount, cur.draftCount],
    ];
    for (const [label, from, to] of pairs) {
      if (from !== to) deltas.push({ label, from, to });
    }
  }

  items.sort((a, b) => b.at.localeCompare(a.at));

  return {
    items,
    newOrders,
    newOrderCount: newOrders.length,
    deltas,
    quiet: items.length === 0 && deltas.length === 0,
  };
}
