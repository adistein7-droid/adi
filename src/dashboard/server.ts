import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ShopifyClient, ProductDraftInput, MetafieldEntry, StagedMedia } from '../shopify/client.js';
import { readFile } from 'node:fs/promises';
import { runDoctor } from '../pipeline/run-doctor.js';
import { computeOrderStats } from '../jun/order-flags.js';
import { parseInputDir } from '../input/parse-input-dir.js';
import { readDashboardState, markSeen } from './state.js';
import { listRuns, readRunArtifact } from './runs.js';
import { buildInbox } from './inbox.js';
import { buildFeed, computeSnapshot } from './feed.js';
import {
  startRunJob,
  startEnhanceJob,
  startPushJob,
  listJobs,
  getJob,
  listInputArtists,
} from './jobs.js';
import { INDEX_HTML } from './ui.js';

export interface DashboardServerOptions {
  client: ShopifyClient | null;
  hasShopifyEnv: boolean;
  hasOpenAIEnv: boolean;
  outputsRoot: string;
  collectionHandle: string;
  port: number;
  host?: string;
  openAIApiKey: string | null;
  model: string;
}

function sendJson(res: ServerResponse, status: number, obj: unknown): void {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(body);
}

function sendHtml(res: ServerResponse, html: string): void {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(html);
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  const MAX = 60 * 1024 * 1024; // 60 MB — generous for base64 images
  for await (const chunk of req) {
    total += (chunk as Buffer).length;
    if (total > MAX) throw new Error('Request body too large');
    chunks.push(chunk as Buffer);
  }
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}

function stripHtml(s: string): string {
  return s.replace(/<[^>]*>/g, '').trim();
}

interface UploadImage {
  filename?: string;
  mimeType?: string;
  dataBase64?: string;
}

async function stageImages(client: ShopifyClient, images: UploadImage[]): Promise<StagedMedia[]> {
  const media: StagedMedia[] = [];
  for (const img of images) {
    if (!img || !img.dataBase64) continue;
    const filename = img.filename || 'image.jpg';
    const dir = await mkdtemp(join(tmpdir(), 'adi-upload-'));
    const tmp = join(dir, filename.replace(/[^a-zA-Z0-9._-]/g, '_'));
    try {
      await writeFile(tmp, Buffer.from(img.dataBase64, 'base64'));
      const resourceUrl = await client.stageImageUpload(tmp, filename, img.mimeType || 'image/jpeg');
      media.push({ resourceUrl, altText: null });
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }
  return media;
}

export function startDashboardServer(opts: DashboardServerOptions): Promise<Server> {
  const { client, outputsRoot, collectionHandle } = opts;

  const handler = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = new URL(req.url || '/', 'http://localhost');
    const p = url.pathname;
    const method = req.method || 'GET';

    if (method === 'GET' && (p === '/' || p === '/index.html')) return sendHtml(res, INDEX_HTML);
    if (p === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (!p.startsWith('/api/')) return sendJson(res, 404, { error: 'Not found' });

    const requireClient = (): ShopifyClient => {
      if (!client) throw new Error('Shopify is not configured — add SHOPIFY_* credentials to .env');
      return client;
    };

    // ── GET endpoints ──────────────────────────────────────────────────────
    if (method === 'GET') {
      switch (true) {
        case p === '/api/config':
          return sendJson(res, 200, {
            hasShopify: opts.hasShopifyEnv,
            hasOpenAI: opts.hasOpenAIEnv,
            storeDomain: process.env.SHOPIFY_STORE_DOMAIN || null,
          });

        case p === '/api/overview': {
          const products = client ? await client.listAllProducts() : [];
          const counts = {
            total: products.length,
            active: products.filter((x) => x.status === 'ACTIVE').length,
            draft: products.filter((x) => x.status === 'DRAFT').length,
          };
          let orders = null;
          if (client) {
            try {
              orders = computeOrderStats(await client.listRecentOrders(50));
            } catch {
              orders = null;
            }
          }
          const doctor = await runDoctor({
            client,
            hasShopifyEnv: opts.hasShopifyEnv,
            hasOpenAIEnv: opts.hasOpenAIEnv,
            outputsRoot,
            artistCollectionHandle: collectionHandle,
          });
          return sendJson(res, 200, { counts, orders, doctor });
        }

        case p === '/api/whats-new': {
          const state = await readDashboardState(outputsRoot);
          const currentSnapshot = await computeSnapshot(client, outputsRoot);
          const feed = await buildFeed({
            client,
            outputsRoot,
            lastSeenAt: state.lastSeenAt,
            lastSnapshot: state.lastSnapshot,
            currentSnapshot,
          });
          return sendJson(res, 200, {
            lastSeenAt: state.lastSeenAt,
            generatedAt: new Date().toISOString(),
            snapshot: currentSnapshot,
            ...feed,
          });
        }

        case p === '/api/inbox':
          return sendJson(res, 200, await buildInbox({
            client,
            hasShopifyEnv: opts.hasShopifyEnv,
            outputsRoot,
          }));

        case p === '/api/preview': {
          const relPath = url.searchParams.get('path') || '';
          const result = await readRunArtifact(outputsRoot, relPath, 'preview.html');
          if (!result) return sendJson(res, 404, { error: 'No preview for this run' });
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
          res.end(result.content);
          return;
        }

        case p === '/api/products': {
          const products = client ? await client.listAllProducts() : [];
          return sendJson(res, 200, { products });
        }

        case p === '/api/orders': {
          if (!client) return sendJson(res, 200, { orders: [] });
          try {
            return sendJson(res, 200, { orders: await client.listRecentOrders(50) });
          } catch (err) {
            return sendJson(res, 200, { orders: [], error: err instanceof Error ? err.message : String(err) });
          }
        }

        case p === '/api/runs':
          return sendJson(res, 200, { runs: await listRuns(outputsRoot) });

        case p === '/api/runs/artifact': {
          const relPath = url.searchParams.get('path') || '';
          const artifact = url.searchParams.get('artifact') || '';
          const result = await readRunArtifact(outputsRoot, relPath, artifact);
          if (!result) return sendJson(res, 404, { error: 'Artifact not found' });
          return sendJson(res, 200, result);
        }

        case p === '/api/ai/inputs':
          return sendJson(res, 200, {
            artists: await listInputArtists(),
            hasOpenAI: opts.hasOpenAIEnv,
            hasShopify: opts.hasShopifyEnv,
          });

        case p === '/api/ai/jobs':
          return sendJson(res, 200, { jobs: listJobs() });

        case p.startsWith('/api/ai/jobs/'): {
          const id = decodeURIComponent(p.slice('/api/ai/jobs/'.length));
          const job = getJob(id);
          if (!job) return sendJson(res, 404, { error: 'Job not found' });
          return sendJson(res, 200, job);
        }

        default:
          return sendJson(res, 404, { error: 'Not found' });
      }
    }

    // ── POST endpoints ─────────────────────────────────────────────────────
    if (method === 'POST') {
      const body = await readJsonBody(req);

      switch (p) {
        case '/api/seen': {
          const snapshot = await computeSnapshot(client, outputsRoot);
          const { previous } = await markSeen(outputsRoot, snapshot);
          const state = await readDashboardState(outputsRoot);
          return sendJson(res, 200, { ok: true, previous, lastSeenAt: state.lastSeenAt });
        }

        case '/api/validate': {
          const inputDir = String(body.inputDir || '').trim();
          if (!inputDir) return sendJson(res, 400, { error: 'inputDir required' });
          const result = await parseInputDir(inputDir);
          if (!result.ok) {
            return sendJson(res, 200, { ok: false, errors: result.errors });
          }
          return sendJson(res, 200, {
            ok: true,
            artistName: result.data.artistName,
            artistSlug: result.data.artistSlug,
            products: result.data.products.map((pr) => ({
              productSlug: pr.productSlug,
              images: pr.images.length,
              purchaseMode: pr.purchaseMode,
            })),
            collectionImage: Boolean(result.data.collectionImagePath),
          });
        }

        case '/api/push': {
          const c = requireClient();
          const runDir = String(body.runDir || '').trim();
          if (!runDir) return sendJson(res, 400, { error: 'runDir required' });
          const job = startPushJob({
            client: c,
            runDir,
            inputDir: body.inputDir ? String(body.inputDir) : undefined,
          });
          return sendJson(res, 200, { id: job.id });
        }

        case '/api/products/publish-drafts': {
          const c = requireClient();
          const products = await c.listAllProducts();
          const drafts = products.filter((pr) => pr.status === 'DRAFT');
          let published = 0;
          const failures: Array<{ id: string; error: string }> = [];
          for (const pr of drafts) {
            try {
              await c.setProductStatus(pr.id, 'ACTIVE');
              published++;
            } catch (err) {
              failures.push({ id: pr.id, error: err instanceof Error ? err.message : String(err) });
            }
          }
          return sendJson(res, 200, { ok: true, published, attempted: drafts.length, failures });
        }

        case '/api/publish-headless': {
          const c = requireClient();
          const result = await c.publishActiveToHeadless();
          return sendJson(res, 200, { ok: true, ...result });
        }

        case '/api/products': {
          const c = requireClient();
          const title = String(body.title || '').trim();
          if (!title) return sendJson(res, 400, { error: 'Title is required' });
          const purchaseMode = body.purchaseMode === 'contact_for_price' ? 'contact_for_price' : 'priced';
          const description = String(body.description || '');
          const vendor = String(body.vendor || '');
          const ns = 'adi_s';
          const metafields: MetafieldEntry[] = [];
          const addMf = (key: string, value: unknown) => {
            const v = String(value || '').trim();
            if (v) metafields.push({ namespace: ns, key, type: 'single_line_text_field', value: v });
          };
          addMf('medium', body.medium);
          addMf('dimensions', body.dimensions);
          addMf('edition_info', body.edition);
          addMf('artist_name', vendor);
          metafields.push({ namespace: ns, key: 'purchase_mode', type: 'single_line_text_field', value: purchaseMode });

          const tags = String(body.tags || '')
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);

          const input: ProductDraftInput = {
            productSlug: slugify(title) + '-' + Date.now(),
            title,
            bodyHtml: description,
            vendor,
            productType: String(body.productType || 'Artwork'),
            tags,
            price: purchaseMode === 'priced' ? String(body.price || '0') : null,
            purchaseMode,
            metafields,
            seo: { metaTitle: title, metaDescription: stripHtml(description).slice(0, 160) },
          };

          const media = await stageImages(c, (body.images as UploadImage[]) || []);
          const gid = await c.createProductDraft(input, media);

          let collectionWarning: string | null = null;
          const handle = String(body.collectionHandle || '').trim();
          if (handle) {
            try {
              const colGid = await c.findOrCreateCollection({
                handle,
                title: handle,
                bodyHtml: '',
                metafields: [],
              });
              await c.assignProductToCollection(gid, colGid);
            } catch (err) {
              collectionWarning = err instanceof Error ? err.message : String(err);
            }
          }

          return sendJson(res, 200, { ok: true, id: gid, title, collectionWarning });
        }

        case '/api/products/status': {
          const c = requireClient();
          const id = String(body.id || '');
          const status = String(body.status || '');
          if (!id) return sendJson(res, 400, { error: 'Product id required' });
          if (!['ACTIVE', 'DRAFT', 'ARCHIVED'].includes(status)) {
            return sendJson(res, 400, { error: 'Invalid status' });
          }
          await c.setProductStatus(id, status as 'ACTIVE' | 'DRAFT' | 'ARCHIVED');
          return sendJson(res, 200, { ok: true });
        }

        case '/api/products/price': {
          const c = requireClient();
          const id = String(body.id || '');
          const price = String(body.price || '').trim();
          if (!id) return sendJson(res, 400, { error: 'Product id required' });
          if (!/^\d+(\.\d{1,2})?$/.test(price)) {
            return sendJson(res, 400, { error: 'Price must be a number like 1500 or 1500.00' });
          }
          await c.updateProductPrice(id, price);
          return sendJson(res, 200, { ok: true });
        }

        case '/api/ai/run': {
          if (!opts.hasOpenAIEnv || !opts.openAIApiKey) {
            return sendJson(res, 400, { error: 'OPENAI_API_KEY is not set in .env' });
          }
          const inputDir = String(body.inputDir || '').trim();
          if (!inputDir) return sendJson(res, 400, { error: 'inputDir required' });
          const job = startRunJob({
            inputDir,
            outputsRoot,
            openAIApiKey: opts.openAIApiKey,
            model: opts.model,
          });
          return sendJson(res, 200, { id: job.id });
        }

        case '/api/ai/enhance': {
          if (!opts.hasOpenAIEnv || !opts.openAIApiKey) {
            return sendJson(res, 400, { error: 'OPENAI_API_KEY is not set in .env' });
          }
          const c = requireClient();
          const job = startEnhanceJob({
            client: c,
            openAIApiKey: opts.openAIApiKey,
            model: opts.model,
            outputsRoot,
            collectionHandle: body.collection ? String(body.collection) : null,
            apply: Boolean(body.apply),
          });
          return sendJson(res, 200, { id: job.id });
        }

        default:
          return sendJson(res, 404, { error: 'Not found' });
      }
    }

    return sendJson(res, 405, { error: 'Method not allowed' });
  };

  const server = createServer((req, res) => {
    handler(req, res).catch((err) => {
      if (!res.headersSent) {
        sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
      } else {
        res.end();
      }
    });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(opts.port, opts.host || '127.0.0.1', () => resolve(server));
  });
}
