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
  writeFile?: boolean;
}

interface EnhancePreviewsInfo {
  count: number;
  /** YYYY-MM-DD of the oldest preview file, or null when none. */
  oldestDay: string | null;
}

async function inspectEnhancePreviews(outputsRoot: string): Promise<EnhancePreviewsInfo> {
  const dir = join(outputsRoot, '_enhance');
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return { count: 0, oldestDay: null };
  }
  const md = entries.filter((e) => e.endsWith('.md'));
  let oldest: number | null = null;
  for (const e of md) {
    try {
      const st = await stat(join(dir, e));
      if (oldest == null || st.mtimeMs < oldest) oldest = st.mtimeMs;
    } catch {
      continue;
    }
  }
  return {
    count: md.length,
    oldestDay: oldest == null ? null : new Date(oldest).toISOString().slice(0, 10),
  };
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

  // ── Catalog (whole store) + hygiene gaps ─────────────────────────────────
  const catalogLines: string[] = [];
  const gapLines: string[] = [];
  let draftCount: number | null = null;
  if (opts.client) {
    try {
      const all = await opts.client.listAllProducts();
      const active = all.filter((p) => p.status === 'ACTIVE');
      const drafts = all.filter((p) => p.status === 'DRAFT');
      draftCount = drafts.length;
      const contactForPrice = active.filter((p) => p.purchaseMode === 'contact_for_price');
      catalogLines.push(
        `- **${active.length}** active product(s) store-wide (**${contactForPrice.length}** contact-for-price by design)`,
        `- **${drafts.length}** draft product(s) awaiting review`,
      );
      const byArtist = new Map<string, number>();
      for (const p of active) {
        const a = p.artistName?.trim() || 'Unknown artist';
        byArtist.set(a, (byArtist.get(a) ?? 0) + 1);
      }
      const breakdown = [...byArtist.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([a, n]) => `${a} ${n}`)
        .join(' · ');
      if (breakdown) catalogLines.push(`- By artist: ${breakdown}`);

      // Hygiene gaps over ACTIVE products (never invent values — flag for Adi).
      const gap = (label: string, items: typeof active) => {
        if (items.length === 0) return;
        const examples = items
          .slice(0, 3)
          .map((p) => p.title)
          .join('; ');
        gapLines.push(
          `- **${items.length}** ${label} — e.g. ${examples}${items.length > 3 ? '; …' : ''}`,
        );
      };
      gap(
        'priced product(s) with missing/zero price',
        active.filter((p) => p.purchaseMode === 'priced' && !(parseFloat(p.price ?? '0') > 0)),
      );
      gap(
        'product(s) with empty description',
        active.filter((p) => p.descriptionHtml.trim() === ''),
      );
      gap('missing `medium` metafield', active.filter((p) => !p.medium));
      gap('missing `dimensions` metafield', active.filter((p) => !p.dimensions));
      gap('missing Hebrew title (`title_he`)', active.filter((p) => p.hasHebrewTitle === false));
      gap(
        'missing Hebrew description (`description_he`)',
        active.filter((p) => p.hasHebrewDescription === false),
      );
    } catch {
      catalogLines.push('- Could not read catalog — check Shopify connection.');
    }
  } else {
    catalogLines.push('- Shopify not configured.');
  }
  sections.push({ title: 'Catalog', lines: catalogLines });
  sections.push({
    title: 'Catalog gaps',
    lines:
      gapLines.length > 0
        ? [...gapLines, '- Fix via Shopify data (metafields/copy) — no site deploy needed.']
        : ['- No gaps — every active product has price, description, medium, dimensions, and Hebrew copy.'],
  });

  // ── Approvals inbox ──────────────────────────────────────────────────────
  const inboxLines: string[] = [];
  const previews = await inspectEnhancePreviews(outputsRoot);
  if (previews.count > 0) {
    const age = previews.oldestDay ? ` (oldest from ${previews.oldestDay})` : '';
    inboxLines.push(
      `- **${previews.count}** enhance preview file(s) in \`outputs/_enhance/\`${age} — review before \`--apply\`, or delete if no longer wanted.`,
    );
  }
  const newestRun = await findNewestRunDir(outputsRoot);
  if (newestRun) {
    const runPath = newestRun.replace(/\\/g, '/');
    if (draftCount === 0) {
      inboxLines.push(`- Latest pipeline run: \`${runPath}\` — no drafts pending in Shopify (already pushed/published).`);
    } else if (draftCount != null) {
      inboxLines.push(`- Latest pipeline run: \`${runPath}\` — **${draftCount}** draft(s) in Shopify await review/publish.`);
    } else {
      inboxLines.push(`- Latest pipeline run: \`${runPath}\` — push drafts if not yet in Shopify.`);
    }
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
