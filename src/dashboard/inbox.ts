import type { ShopifyClient } from '../shopify/client.js';
import { listRuns } from './runs.js';
import { listInputArtists } from './jobs.js';
import { flagOrders } from '../jun/order-flags.js';

/**
 * The decision inbox — the operator's "what needs me right now" list. Embodies
 * the north star: upload art → approve → everything else runs. Each item is an
 * action the operator can take (or a heads-up), so the store can run almost
 * automatically with the human only approving things that go live or cost money.
 */

export type InboxSeverity = 'urgent' | 'warn' | 'todo' | 'info';

export type InboxActionKind =
  | 'publish-drafts'
  | 'publish-headless'
  | 'run'
  | 'push'
  | 'review-run'
  | 'open-store'
  | 'open-orders'
  | 'open-enhance';

export interface InboxAction {
  kind: InboxActionKind;
  label: string;
  payload?: Record<string, unknown>;
}

export interface InboxItem {
  id: string;
  severity: InboxSeverity;
  title: string;
  detail: string;
  action: InboxAction | null;
}

export interface InboxResult {
  items: InboxItem[];
  counts: { urgent: number; warn: number; todo: number; info: number; total: number };
  allClear: boolean;
}

export interface BuildInboxOptions {
  client: ShopifyClient | null;
  hasShopifyEnv: boolean;
  outputsRoot: string;
  inputsRoot?: string;
}

const SEVERITY_ORDER: Record<InboxSeverity, number> = { urgent: 0, warn: 1, todo: 2, info: 3 };

export async function buildInbox(opts: BuildInboxOptions): Promise<InboxResult> {
  const items: InboxItem[] = [];

  if (!opts.hasShopifyEnv || !opts.client) {
    items.push({
      id: 'no-shopify',
      severity: 'warn',
      title: 'Shopify is not connected',
      detail: 'Add SHOPIFY_* credentials to your .env file to manage the store.',
      action: null,
    });
  }

  // ── Store-side: drafts waiting + order flags ───────────────────────────────
  if (opts.client) {
    try {
      const products = await opts.client.listAllProducts();
      const draft = products.filter((p) => p.status === 'DRAFT').length;
      if (draft > 0) {
        items.push({
          id: 'drafts',
          severity: 'todo',
          title: `${draft} draft product(s) ready to publish`,
          detail: 'Review and publish drafts so they appear on the live store.',
          action: { kind: 'publish-drafts', label: 'Publish all drafts' },
        });
      }
    } catch {
      /* product read errors surface in the doctor panel */
    }

    try {
      const cov = await opts.client.getHeadlessCoverage();
      if (cov.headlessFound && (cov.activeNotPublished > 0 || cov.collectionsNotPublished > 0)) {
        const parts: string[] = [];
        if (cov.activeNotPublished > 0) parts.push(`${cov.activeNotPublished} product(s)`);
        if (cov.collectionsNotPublished > 0) parts.push(`${cov.collectionsNotPublished} collection(s)`);
        items.push({
          id: 'headless-gap',
          severity: 'todo',
          title: `${parts.join(' + ')} not on the live site yet`,
          detail:
            'Publish active products and collections to the Guzmmelier Headless channel so the storefront can show them. No tokens.',
          action: { kind: 'publish-headless', label: 'Publish to live site' },
        });
      }
    } catch {
      /* coverage read errors surface in the doctor panel */
    }

    try {
      const orders = await opts.client.listRecentOrders(50);
      for (const f of flagOrders(orders)) {
        const sev: InboxSeverity = f.severity === 'urgent' ? 'urgent' : f.severity === 'warn' ? 'warn' : 'info';
        items.push({
          id: 'order-' + f.orderId,
          severity: sev,
          title: `${f.code.replace(/_/g, ' ')} — ${f.orderName}`,
          detail: f.message,
          action: { kind: 'open-orders', label: 'View orders' },
        });
      }
    } catch {
      /* orders may be unavailable; not an inbox failure */
    }
  }

  // ── Pipeline-side: pending pushes + new artist folders + enhance previews ──
  const runs = await listRuns(opts.outputsRoot);
  let pendingPush = 0;
  for (const run of runs) {
    const hasPayloads = run.artifacts.includes('shopify_payloads.json');
    const pushed = run.artifacts.includes('push_log.json');
    if (hasPayloads && !pushed) {
      pendingPush++;
      if (pendingPush <= 5) {
        items.push({
          id: 'push-' + run.relPath,
          severity: 'todo',
          title: `Run not pushed: ${run.artist} · ${run.runId}`,
          detail: 'This pipeline run produced drafts that were never sent to Shopify.',
          action: { kind: 'push', label: 'Push to Shopify', payload: { runDir: 'outputs/' + run.relPath } },
        });
      }
    }
    if (run.qaStatus && /block|fail/i.test(run.qaStatus)) {
      items.push({
        id: 'qa-' + run.relPath,
        severity: 'warn',
        title: `QA blocked: ${run.artist} · ${run.runId}`,
        detail: 'The QA agent flagged this run. Review before pushing.',
        action: { kind: 'review-run', label: 'Review run', payload: { relPath: run.relPath } },
      });
    }
  }

  const inputArtists = await listInputArtists(opts.inputsRoot ?? 'inputs');
  const artistsWithRuns = new Set(runs.map((r) => r.artist));
  for (const artist of inputArtists) {
    if (!artistsWithRuns.has(artist)) {
      items.push({
        id: 'new-folder-' + artist,
        severity: 'todo',
        title: `New artist folder "${artist}" has no run yet`,
        detail: 'Run the AI pipeline to research, write, and prepare draft listings.',
        action: { kind: 'run', label: 'Onboard this artist', payload: { artist } },
      });
    }
  }

  items.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  const counts = {
    urgent: items.filter((i) => i.severity === 'urgent').length,
    warn: items.filter((i) => i.severity === 'warn').length,
    todo: items.filter((i) => i.severity === 'todo').length,
    info: items.filter((i) => i.severity === 'info').length,
    total: items.length,
  };

  return { items, counts, allClear: items.length === 0 };
}
