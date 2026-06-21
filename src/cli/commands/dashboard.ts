import type { Command } from 'commander';
import { spawn } from 'node:child_process';
import { ShopifyClientImpl } from '../../shopify/client-impl.js';
import { loadShopifyEnv } from '../../config/env.js';
import { startDashboardServer } from '../../dashboard/server.js';

function hasShopifyEnv(): boolean {
  return Boolean(process.env.SHOPIFY_STORE_DOMAIN && process.env.SHOPIFY_ADMIN_API_ACCESS_TOKEN);
}

function hasOpenAIEnv(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

function openBrowser(url: string): void {
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
    } else {
      spawn('xdg-open', [url], { stdio: 'ignore', detached: true }).unref();
    }
  } catch {
    /* opening the browser is best-effort */
  }
}

/**
 * `adi_s dashboard` — local web dashboard to manage the store from your
 * computer. Browsing, "what happened while away", and uploading/publishing
 * items all use the Shopify Admin API and spend NO AI tokens. The optional AI
 * actions (run/enhance) are clearly marked and confirmed in the UI.
 */
export function registerDashboardCommand(program: Command): void {
  program
    .command('dashboard')
    .description('Local web dashboard to manage the store (no AI tokens unless you opt in)')
    .option('--port <number>', 'Port to listen on', '4317')
    .option('--host <host>', 'Host/interface to bind', '127.0.0.1')
    .option('--no-open', 'Do not open the browser automatically')
    .option('--outputs-root <path>', 'Outputs directory to scan', 'outputs')
    .option('--collection <handle>', 'Primary artist collection handle', 'itzik-mevorah')
    .action(
      async (opts: {
        port?: string;
        host?: string;
        open?: boolean;
        outputsRoot?: string;
        collection?: string;
      }) => {
        let client = null;
        if (hasShopifyEnv()) {
          try {
            client = new ShopifyClientImpl(loadShopifyEnv());
          } catch {
            client = null;
          }
        }

        const port = Number(opts.port ?? '4317') || 4317;
        const host = opts.host ?? '127.0.0.1';

        try {
          await startDashboardServer({
            client,
            hasShopifyEnv: hasShopifyEnv(),
            hasOpenAIEnv: hasOpenAIEnv(),
            outputsRoot: opts.outputsRoot ?? 'outputs',
            collectionHandle: opts.collection ?? 'itzik-mevorah',
            port,
            host,
            openAIApiKey: process.env.OPENAI_API_KEY ?? null,
            model: process.env.ADI_S_MODEL ?? 'gpt-5.4',
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('EADDRINUSE')) {
            console.error(`[adi_s] Port ${port} is already in use. Try: adi_s dashboard --port ${port + 1}`);
          } else {
            console.error('[adi_s] Could not start dashboard:', msg);
          }
          process.exit(1);
        }

        const url = `http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`;
        const lines = [
          '',
          '  Guzmmelier — Store Dashboard',
          `  ${url}`,
          '',
          hasShopifyEnv()
            ? '  Shopify: connected (store data is live)'
            : '  Shopify: NOT configured — add SHOPIFY_* to .env to see store data',
          hasOpenAIEnv()
            ? '  OpenAI:  configured (AI actions available — these spend tokens)'
            : '  OpenAI:  not set — everything works except the AI actions',
          '',
          '  Everyday management (browse, what-happened, upload, publish) spends NO tokens.',
          '  Press Ctrl+C to stop.',
          '',
        ];
        process.stdout.write(lines.join('\n') + '\n');

        if (opts.open !== false) openBrowser(url);
      },
    );
}
