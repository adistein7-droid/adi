/**
 * Deploy guzmmelier-site/dist/ to Hostinger via FTP (port 21) or SFTP (port 65002).
 *
 * Single Web Hosting (Guzmmelier): FTP only — Hostinger confirmed:
 *   Host: guzmmelier.com
 *   User: u357413224
 *   Port: 21
 *   Remote path: public_html
 *
 * Add to adi-main .env (never commit):
 *   GUZMMELIER_SITE_PATH=c:\PlayGround\guzmmelier-site
 *   HOSTINGER_FTP_HOST=guzmmelier.com
 *   HOSTINGER_FTP_USER=u357413224
 *   HOSTINGER_FTP_PASSWORD=...
 *   HOSTINGER_FTP_PORT=21
 *   HOSTINGER_FTP_REMOTE_PATH=public_html
 *   FTPS is default. Set HOSTINGER_FTP_INSECURE=1 only on trusted networks if FTPS fails.
 *   Prefer --deploy=github (GitHub Actions) on public networks.
 *
 * Legacy SFTP vars (HOSTINGER_SFTP_*) still work if HOSTINGER_USE_SFTP=1.
 */

import { Client as FtpClient } from 'basic-ftp';
import SftpClient from 'ssh2-sftp-client';
import { readdir, stat } from 'node:fs/promises';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ADI_ROOT = join(__dirname, '..');
const SITE_ROOT = process.env.GUZMMELIER_SITE_PATH ?? join(ADI_ROOT, '..', 'guzmmelier-site');
const DIST = join(SITE_ROOT, 'dist');

const useSftp = process.env.HOSTINGER_USE_SFTP === '1';
const host =
  (useSftp ? process.env.HOSTINGER_SFTP_HOST : null) ??
  process.env.HOSTINGER_FTP_HOST ??
  process.env.HOSTINGER_SFTP_HOST ??
  'guzmmelier.com';
const user =
  process.env.HOSTINGER_FTP_USER ??
  process.env.HOSTINGER_SFTP_USER;
const password =
  process.env.HOSTINGER_FTP_PASSWORD ??
  process.env.HOSTINGER_SFTP_PASSWORD;
const port = Number(
  useSftp
    ? (process.env.HOSTINGER_SFTP_PORT ?? 65002)
    : (process.env.HOSTINGER_FTP_PORT ?? process.env.HOSTINGER_SFTP_PORT ?? 21),
);
const remotePath =
  process.env.HOSTINGER_FTP_REMOTE_PATH ??
  process.env.HOSTINGER_SFTP_REMOTE_PATH ??
  'public_html';

const REMOTE_CANDIDATES = [
  remotePath,
  'public_html',
  '/domains/guzmmelier.com/public_html',
  '/public_html',
].filter((v, i, a) => a.indexOf(v) === i);

if (!host || !user || !password) {
  console.error('Missing Hostinger deploy credentials in .env:');
  console.error('  HOSTINGER_FTP_HOST, HOSTINGER_FTP_USER, HOSTINGER_FTP_PASSWORD');
  process.exit(1);
}

async function collectFiles(dir, base = dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) files.push(...(await collectFiles(full, base)));
    else files.push({ local: full, remote: relative(base, full).replace(/\\/g, '/') });
  }
  return files;
}

function resolveFtpSecure() {
  if (process.env.HOSTINGER_FTP_INSECURE === '1') {
    console.warn(
      '⚠ HOSTINGER_FTP_INSECURE=1 — FTP credentials and files are sent in cleartext. Use only on trusted networks, or prefer --deploy=github.',
    );
    return false;
  }
  if (process.env.HOSTINGER_FTP_SECURE === '0') {
    console.warn(
      '⚠ HOSTINGER_FTP_SECURE=0 — cleartext FTP. Prefer GitHub Actions deploy on public networks.',
    );
    return false;
  }
  return true;
}

async function deployFtp(files) {
  const secure = resolveFtpSecure();
  const proto = secure ? (port === 21 ? 'FTPS' : `FTPS:${port}`) : port === 21 ? 'FTP' : `FTP:${port}`;
  console.log(`${proto} ${user}@${host}:${port} → ${remotePath}`);
  console.log(`Uploading ${files.length} files from ${DIST} …`);

  const client = new FtpClient(60000);
  client.ftp.verbose = process.env.HOSTINGER_FTP_VERBOSE === '1';

  await client.access({
    host,
    user,
    password,
    port,
    secure,
  });

  for (const remoteTry of REMOTE_CANDIDATES) {
    try {
      await client.ensureDir(remoteTry);
      await client.cd(remoteTry);
      for (const f of files) {
        const remoteDir = f.remote.includes('/')
          ? f.remote.replace(/\/[^/]+$/, '')
          : '.';
        if (remoteDir !== '.') await client.ensureDir(remoteDir);
        await client.uploadFrom(f.local, f.remote);
        process.stdout.write('.');
      }
      client.close();
      console.log(`\n✓ Deployed to ${remoteTry}`);
      return;
    } catch (e) {
      console.log(`  path ${remoteTry} failed: ${e.message}`);
      try {
        await client.cd('/');
      } catch {
        /* reconnect on next try */
      }
    }
  }

  client.close();
  throw new Error('Could not upload to public_html — set HOSTINGER_FTP_REMOTE_PATH in .env');
}

async function deploySftp(files) {
  console.log(`SFTP ${user}@${host}:${port} → ${remotePath}`);
  console.log(`Uploading ${files.length} files from ${DIST} …`);

  const sftp = new SftpClient();
  await sftp.connect({ host, port, username: user, password, readyTimeout: 30000 });

  for (const remoteTry of REMOTE_CANDIDATES) {
    try {
      await sftp.list(remoteTry);
      for (const f of files) {
        const remoteFile = `${remoteTry}/${f.remote}`.replace(/\/+/g, '/');
        const remoteDir = remoteFile.replace(/\/[^/]+$/, '');
        await sftp.mkdir(remoteDir, true);
        await sftp.put(f.local, remoteFile);
        process.stdout.write('.');
      }
      await sftp.end();
      console.log(`\n✓ Deployed to ${remoteTry}`);
      return;
    } catch (e) {
      console.log(`  path ${remoteTry} failed: ${e.message}`);
    }
  }

  await sftp.end();
  throw new Error('Could not find public_html on server — set HOSTINGER_SFTP_REMOTE_PATH in .env');
}

async function main() {
  try {
    await stat(DIST);
  } catch {
    console.error(`dist/ not found at ${DIST} — run site-publish with build first`);
    process.exit(1);
  }

  const files = await collectFiles(DIST);
  if (useSftp || port === 65002) {
    await deploySftp(files);
  } else {
    await deployFtp(files);
  }
  console.log('Test: https://guzmmelier.com/ and /artists/itzik-mevorah');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
