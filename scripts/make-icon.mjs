// Generates a branded Windows .ico for the desktop shortcut from a vector SVG
// (font-independent monogram), so it renders crisply at every size.
// Run: node scripts/make-icon.mjs
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(repo, 'assets');

const CHARCOAL = '#0b0b0d';
const GOLD = '#c9a86a';
const CREAM = '#ece7df';

// A gallery monogram: charcoal rounded tile, thin gold frame, serif "G".
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
  <rect width="256" height="256" rx="56" fill="${CHARCOAL}"/>
  <rect x="20" y="20" width="216" height="216" rx="42" fill="none" stroke="${GOLD}" stroke-width="3"/>
  <text x="128" y="178" text-anchor="middle"
        font-family="Georgia, 'Times New Roman', 'DejaVu Serif', serif"
        font-size="158" fill="${CREAM}">G</text>
</svg>`;

const sizes = [16, 32, 48, 64, 128, 256];

function buildIco(images) {
  const count = images.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  const entries = Buffer.alloc(16 * count);
  let offset = 6 + 16 * count;
  const bodies = [];
  images.forEach((img, i) => {
    const b = i * 16;
    entries.writeUInt8(img.size >= 256 ? 0 : img.size, b + 0);
    entries.writeUInt8(img.size >= 256 ? 0 : img.size, b + 1);
    entries.writeUInt8(0, b + 2);
    entries.writeUInt8(0, b + 3);
    entries.writeUInt16LE(1, b + 4);
    entries.writeUInt16LE(32, b + 6);
    entries.writeUInt32LE(img.data.length, b + 8);
    entries.writeUInt32LE(offset, b + 12);
    offset += img.data.length;
    bodies.push(img.data);
  });
  return Buffer.concat([header, entries, ...bodies]);
}

const svgBuf = Buffer.from(svg);
const images = [];
for (const size of sizes) {
  const data = await sharp(svgBuf, { density: 384 }).resize(size, size).png().toBuffer();
  images.push({ size, data });
}

await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, 'guzmmelier.ico'), buildIco(images));
// 256px preview for visual QA
await writeFile(join(outDir, 'guzmmelier-256.png'), images[images.length - 1].data);

console.log('Wrote assets/guzmmelier.ico and assets/guzmmelier-256.png');
