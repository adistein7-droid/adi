// One-time OAuth helper: obtains a durable Admin API access token for adi_s and
// writes it into .env as SHOPIFY_ADMIN_API_ACCESS_TOKEN.
//
// Run:  node --env-file=.env scripts/get-admin-token.mjs
//
// It starts a tiny localhost server, opens Shopify's approve page, catches the
// redirect, exchanges the code for an offline token, and updates .env.
// Safe to delete after it succeeds.

import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const ENV_PATH = join(ROOT, '.env');
const TOML_PATH = join(ROOT, 'shopify.app.toml');

const PORT = 3456;
const REDIRECT_URI = `http://localhost:${PORT}/auth/callback`;
const SCOPES = 'read_products,write_products,read_publications,write_publications';

const shop = process.env.SHOPIFY_STORE_DOMAIN;
const apiSecret = process.env.SHOPIFY_API_SECRET_KEY;

if (!shop || !apiSecret) {
  console.error('Missing SHOPIFY_STORE_DOMAIN or SHOPIFY_API_SECRET_KEY in .env');
  process.exit(1);
}

const tomlRaw = await readFile(TOML_PATH, 'utf8');
const clientId = tomlRaw.match(/client_id\s*=\s*"([^"]+)"/)?.[1];
if (!clientId) {
  console.error('Could not read client_id from shopify.app.toml');
  process.exit(1);
}

const state = randomBytes(16).toString('hex');
const authorizeUrl =
  `https://${shop}/admin/oauth/authorize` +
  `?client_id=${encodeURIComponent(clientId)}` +
  `&scope=${encodeURIComponent(SCOPES)}` +
  `&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
  `&state=${state}`;

async function writeTokenToEnv(token) {
  const raw = await readFile(ENV_PATH, 'utf8');
  const updated = raw.replace(
    /^SHOPIFY_ADMIN_API_ACCESS_TOKEN=.*$/m,
    `SHOPIFY_ADMIN_API_ACCESS_TOKEN=${token}`,
  );
  await writeFile(ENV_PATH, updated, 'utf8');
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname !== '/auth/callback') {
    res.writeHead(204).end();
    return;
  }

  const code = url.searchParams.get('code');
  const returnedState = url.searchParams.get('state');

  if (returnedState !== state || !code) {
    res.writeHead(400, { 'Content-Type': 'text/html' });
    res.end('<h2>State mismatch or missing code. Close this tab and re-run.</h2>');
    return;
  }

  try {
    const tokenResp = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, client_secret: apiSecret, code }),
    });
    const data = await tokenResp.json();
    if (!data.access_token) {
      throw new Error(`No access_token in response: ${JSON.stringify(data)}`);
    }
    await writeTokenToEnv(data.access_token);

    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<h2>✅ Admin token captured and saved to .env. You can close this tab.</h2>');
    console.log('\nSUCCESS: Admin token written to .env');
    console.log('Granted scopes:', data.scope);
    server.close();
    setTimeout(() => process.exit(0), 300);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/html' });
    res.end(`<h2>Token exchange failed: ${err.message}</h2>`);
    console.error('Token exchange failed:', err.message);
    server.close();
    setTimeout(() => process.exit(1), 300);
  }
});

server.listen(PORT, () => {
  console.log('\n=== Authorize URL (opening in your browser) ===');
  console.log(authorizeUrl);
  console.log('\nIf the browser does not open, copy the URL above into it.\n');
  // Open the default browser on Windows.
  spawn('cmd', ['/c', 'start', '', authorizeUrl], { detached: true, stdio: 'ignore' });
});
