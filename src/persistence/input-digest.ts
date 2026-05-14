import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';

/**
 * Compute a SHA-256 digest over all files under `inputDir`.
 * Stable: files sorted by relative path, each entry = `path|size|content`.
 * Records in manifest.json for reproducibility checks across runs. [Decision 1.3 #10]
 */
export async function computeInputDigest(inputDir: string): Promise<string> {
  const entries = await collectFiles(inputDir);
  entries.sort((a, b) => a.relPath.localeCompare(b.relPath));

  const hash = createHash('sha256');
  for (const { relPath, content } of entries) {
    hash.update(`${relPath}|${content.length}|`);
    hash.update(content);
  }
  return hash.digest('hex');
}

async function collectFiles(
  dir: string,
  root: string = dir,
): Promise<Array<{ relPath: string; content: Buffer }>> {
  const entries = await readdir(dir);
  const results: Array<{ relPath: string; content: Buffer }> = [];

  for (const entry of entries) {
    const full = join(dir, entry);
    const info = await stat(full);
    if (info.isDirectory()) {
      results.push(...(await collectFiles(full, root)));
    } else {
      const content = await readFile(full);
      results.push({ relPath: relative(root, full).replace(/\\/g, '/'), content });
    }
  }
  return results;
}
