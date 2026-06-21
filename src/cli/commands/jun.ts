import type { Command } from 'commander';
import { loadShopifyEnv } from '../../config/env.js';
import { ConfigError, mapErrorToExitCode } from '../../errors/map-to-exit-code.js';
import { ShopifyClientImpl } from '../../shopify/client-impl.js';
import { runJunBrief } from '../../jun/run-brief.js';
import { loadKnowledgeBase, suggestFaqAnswer } from '../../jun/knowledge.js';

function hasShopifyEnv(): boolean {
  return Boolean(process.env.SHOPIFY_STORE_DOMAIN && process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN);
}

function shopifyClientOrNull() {
  if (!hasShopifyEnv()) return null;
  try {
    return new ShopifyClientImpl(loadShopifyEnv());
  } catch {
    return null;
  }
}

/**
 * `adi_s jun` — Jun daily store assistant (Epic 15).
 * Approval-first: read and suggest only; never auto-publishes.
 */
export function registerJunCommand(program: Command): void {
  const jun = program
    .command('jun')
    .description('Jun — AI store assistant (daily brief, FAQ suggest; approval-first)');

  jun
    .command('brief')
    .description('Daily command-center report (orders, catalog, approval queue)')
    .option('--outputs-root <path>', 'Outputs directory', 'outputs')
    .option('--no-write', 'Print only; do not write outputs/jun/brief-*.md')
    .action(async (opts: { outputsRoot?: string; write?: boolean }) => {
      try {
        const client = shopifyClientOrNull();
        const result = await runJunBrief({
          client,
          hasShopifyEnv: hasShopifyEnv(),
          outputsRoot: opts.outputsRoot ?? 'outputs',
          writeFile: opts.write !== false,
        });
        process.stdout.write(result.markdown + '\n');
        if (result.outputPath) {
          process.stderr.write(`\nWrote ${result.outputPath.replace(/\\/g, '/')}\n`);
        }
        process.exit(result.ordersError && !result.ordersAvailable ? 1 : 0);
      } catch (err) {
        if (err instanceof ConfigError) console.error(err.message);
        else console.error('[jun]', err instanceof Error ? err.message : err);
        process.exit(mapErrorToExitCode(err));
      }
    });

  jun
    .command('test-orders')
    .description('Smoke-test Shopify order read (requires read_orders scope)')
    .action(async () => {
      try {
        if (!hasShopifyEnv()) {
          console.error('Missing SHOPIFY_STORE_DOMAIN + SHOPIFY_ADMIN_API_ACCESS_TOKEN in .env');
          process.exit(1);
        }
        const client = new ShopifyClientImpl(loadShopifyEnv());
        const orders = await client.listRecentOrders(5);
        console.log(`✓ read_orders OK — fetched ${orders.length} recent order(s)`);
        for (const o of orders.slice(0, 3)) {
          console.log(`  ${o.name}  ${o.financialStatus}  ${o.currencyCode} ${o.totalAmount}`);
        }
        await new Promise((r) => setTimeout(r, 100));
        process.exit(0);
      } catch (err) {
        console.error('✗ Order read failed:', err instanceof Error ? err.message : err);
        console.error('  Add read_orders to your Shopify Admin app and regenerate the token.');
        process.exit(1);
      }
    });

  jun
    .command('faq')
    .description('Suggest an FAQ answer from inputs/jun/knowledge/ (never auto-sends)')
    .argument('<question...>', 'Customer question text')
    .option('--knowledge-root <path>', 'Knowledge base folder', 'inputs/jun/knowledge')
    .action(async (questionParts: string[], opts: { knowledgeRoot?: string }) => {
      try {
        const question = questionParts.join(' ').trim();
        if (!question) {
          console.error('Provide a question, e.g. adi_s jun faq "how long is shipping?"');
          process.exit(1);
        }
        const entries = await loadKnowledgeBase(opts.knowledgeRoot ?? 'inputs/jun/knowledge');
        const suggestion = suggestFaqAnswer(question, entries);
        if (!suggestion) {
          console.log('No knowledge base entries found. Add .md files to inputs/jun/knowledge/');
          process.exit(1);
        }
        console.log(`Confidence: ${suggestion.confidence}${suggestion.needsApproval ? ' (needs your approval before replying)' : ''}`);
        console.log(`Source: ${suggestion.sourceTitle} (${suggestion.sourcePath})`);
        console.log('');
        console.log(suggestion.answer);
        process.exit(suggestion.needsApproval ? 2 : 0);
      } catch (err) {
        console.error('[jun faq]', err instanceof Error ? err.message : err);
        process.exit(1);
      }
    });
}
