import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ShopifyClient } from '../shopify/client.js';
import type { JunOrderFlag } from '../schemas/jun-orders.js';
import { computeOrderStats, flagOrders } from './order-flags.js';
import { loadKnowledgeBase } from './knowledge.js';
import {
  findNewestEnhanceReview,
  findNewestRunDir,
} from '../pipeline/run-doctor.js';
import { readdir, stat } from 'node:fs/promises';

export interface JunBriefSection {
  title: string;
  lines: string[];
}

export interface JunBriefResult {
  generatedAt: string;
  sections: JunBriefSection[];
  flags: JunOrderFlag[];
  markdown: string;
  outputPath: string | null;
  ordersAvailable: boolean;
  ordersError: string | null;
}

export interface RunJunBriefOptions {
  client: ShopifyClient | null;
  hasShopifyEnv: boolean;
  outputsRoot?: string;
  knowledgeRoot?: string;
  junOutputRoot?: string;
  orderLimit?: number;
  artistCollectionHandle?: string;
  writeFile?: boolean;
}

async function countDraftProducts(client: ShopifyClient): Promise<number> {
  const products = await client.listAllProducts();
  return products.filter((p) => p.status === 'DRAFT').length;
}

async function countEnhancePreviews(outputsRoot: string): Promise<number> {
  const dir = join(outputsRoot, '_enhance');
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return 0;
  }
  return entries.filter((e) => e.endsWith('.md')).length;
}

export function formatJunBriefMarkdown(result: Omit<JunBriefResult, 'markdown' | 'outputPath'>): string {
  const lines: string[] = [
    `# Jun — Guzmmelier daily brief`,
    ``,
    `_Generated ${result.generatedAt}_`,
    `_Approval-first: nothing below was executed automatically._`,
    ``,
  ];

  for (const section of result.sections) {
    lines.push(`## ${section.title}`, ``);
    for (const l of section.lines) lines.push(l);
    lines.push(``);
  }

  if (result.flags.length > 0) {
    lines.push(`## Order flags`, ``);
    for (const f of result.flags) {
      lines.push(`- **[${f.severity.toUpperCase()}] ${f.code}** — ${f.message}`);
    }
    lines.push(``);
  }

  if (result.ordersError) {
    lines.push(`> Orders: ${result.ordersError}`, ``);
  }

  lines.push(
    `---`,
    `**Suggested first actions**`,
    `1. Review any urgent order flags in Shopify Admin`,
    `2. Approve pending drafts / enhance previews before publish`,
    `3. Run \`adi_s jun faq "…"\` for customer question suggestions`,
  );

  return lines.join('\n');
}

export async function runJunBrief(opts: RunJunBriefOptions): Promise<JunBriefResult> {
  const outputsRoot = opts.outputsRoot ?? 'outputs';
  const knowledgeRoot = opts.knowledgeRoot ?? 'inputs/jun/knowledge';
  const junOutputRoot = opts.junOutputRoot ?? 'outputs/jun';
  const generatedAt = new Date().toISOString();
  const sections: JunBriefSection[] = [];
  let flags: JunOrderFlag[] = [];
  let ordersAvailable = false;
  let ordersError: string | null = null;

  // ── Orders ───────────────────────────────────────────────────────────────
  const orderLines: string[] = [];
  if (!opts.hasShopifyEnv || !opts.client) {
    orderLines.push('- Shopify not configured — add Admin credentials to `.env`.');
  } else {
    try {
      const orders = await opts.client.listRecentOrders(opts.orderLimit ?? 50);
      ordersAvailable = true;
      const stats = computeOrderStats(orders);
      orderLines.push(
        `- **${stats.newLast24h}** new order(s) in the last 24 hours`,
        `- **${stats.unfulfilled}** unfulfilled (in last ${orders.length} fetched)`,
        `- **${stats.currencyCode} ${stats.revenueLast7d.toFixed(2)}** paid revenue (7 days)`,
      );
      flags = flagOrders(orders);
      if (flags.length === 0) {
        orderLines.push('- No order flags — nothing urgent by current rules.');
      } else {
        orderLines.push(`- **${flags.length}** flag(s) — see below.`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      ordersError =
        msg.includes('Access denied') || msg.includes('access')
          ? 'Admin token missing `read_orders` scope — add in Shopify Admin → Apps → regenerate token.'
          : msg;
      orderLines.push(`- Could not read orders: ${ordersError}`);
    }
  }
  sections.push({ title: 'Orders', lines: orderLines });

  // ── Catalog ──────────────────────────────────────────────────────────────
  const catalogLines: string[] = [];
  if (opts.client) {
    try {
      const handle = opts.artistCollectionHandle ?? 'itzik-mevorah';
      const active = await opts.client.listProductsInCollection(handle);
      const drafts = await countDraftProducts(opts.client);
      catalogLines.push(
        `- **${active.length}** active in \`${handle}\` collection`,
        `- **${drafts}** draft product(s) store-wide`,
      );
    } catch {
      catalogLines.push('- Could not read catalog — check Shopify connection.');
    }
  } else {
    catalogLines.push('- Shopify not configured.');
  }
  sections.push({ title: 'Catalog', lines: catalogLines });

  // ── Approvals inbox ──────────────────────────────────────────────────────
  const inboxLines: string[] = [];
  const enhanceCount = await countEnhancePreviews(outputsRoot);
  if (enhanceCount > 0) {
    inboxLines.push(`- **${enhanceCount}** enhance preview file(s) in \`outputs/_enhance/\` — review before \`--apply\`.`);
  }
  const newestRun = await findNewestRunDir(outputsRoot);
  if (newestRun) {
    inboxLines.push(`- Latest pipeline run: \`${newestRun.replace(/\\/g, '/')}\` — push drafts if not yet in Shopify.`);
  }
  const newestEnhance = await findNewestEnhanceReview(outputsRoot);
  if (newestEnhance) {
    inboxLines.push(`- Latest enhance review: \`${newestEnhance.replace(/\\/g, '/')}\``);
  }
  if (inboxLines.length === 0) {
    inboxLines.push('- No pending enhance previews or obvious pipeline backlog.');
  }
  inboxLines.push('- **Rule:** Jun never publishes products, prices, or customer replies without your approval.');
  sections.push({ title: 'Approval queue', lines: inboxLines });

  // ── Knowledge base ───────────────────────────────────────────────────────
  const kb = await loadKnowledgeBase(knowledgeRoot);
  sections.push({
    title: 'Knowledge base',
    lines: [
      kb.length > 0
        ? `- **${kb.length}** FAQ/policy entries loaded from \`${knowledgeRoot}/\``
        : `- No entries yet — add \`.md\` files to \`${knowledgeRoot}/\``,
      `- Customer FAQ: \`adi_s jun faq "your question"\` (suggest-only until high confidence)`,
    ],
  });

  const core = {
    generatedAt,
    sections,
    flags,
    ordersAvailable,
    ordersError,
  };

  const markdown = formatJunBriefMarkdown(core);
  let outputPath: string | null = null;

  if (opts.writeFile !== false) {
    const day = generatedAt.slice(0, 10);
    await mkdir(junOutputRoot, { recursive: true });
    outputPath = join(junOutputRoot, `brief-${day}.md`);
    await writeFile(outputPath, markdown, 'utf8');

    const inboxPath = join(junOutputRoot, 'inbox.md');
    const inboxMd = [
      `# Jun approval inbox`,
      ``,
      `_Updated ${generatedAt}_`,
      ``,
      ...inboxLines.map((l) => l),
      ``,
      `Full brief: \`${outputPath.replace(/\\/g, '/')}\``,
    ].join('\n');
    await writeFile(inboxPath, inboxMd, 'utf8');
  }

  return { ...core, markdown, outputPath };
}
