/**
 * Build the favicon set from the official AYN logo.
 *
 *   npm run favicons --prefix app
 *
 * Source: public/img/ayn-logo.jpeg — the official mark, used as-is. Run this
 * again if that file is ever replaced; the outputs are committed so the build
 * stays fast and deterministic.
 *
 * Browsers disagree about what they want, so all of it is produced:
 *   favicon.ico          16/32/48 in one file. Still what a browser requests
 *                        by default and what bookmark lists reach for.
 *   favicon-16/32.png    modern tab icon
 *   apple-touch-icon.png 180px, used when the site is saved to an iOS home
 *                        screen; iOS composites onto white, so it is flattened
 *   icon-192/512.png     Android home screen, via site.webmanifest
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = path.resolve(here, '..', 'public');
const SOURCE = path.join(pub, 'img', 'ayn-logo.jpeg');

/** A PNG square of the logo, on white so it never shows as a black box. */
const square = (size) =>
  sharp(SOURCE)
    .resize(size, size, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
    .flatten({ background: '#ffffff' })
    .png({ compressionLevel: 9 })
    .toBuffer();

/**
 * ICO container wrapping PNG images.
 *
 * The format predates PNG but has allowed embedded PNGs since Vista, and
 * every browser that still asks for favicon.ico understands them. Writing the
 * 22-byte header by hand avoids pulling in a dependency for it.
 */
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);              // reserved
  header.writeUInt16LE(1, 2);              // type 1 = icon
  header.writeUInt16LE(images.length, 4);

  let offset = 6 + images.length * 16;
  const entries = [];
  for (const { size, data } of images) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);   // 0 means 256
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt8(0, 2);                        // palette
    e.writeUInt8(0, 3);                        // reserved
    e.writeUInt16LE(1, 4);                     // colour planes
    e.writeUInt16LE(32, 6);                    // bits per pixel
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(e);
  }

  return Buffer.concat([header, ...entries, ...images.map((i) => i.data)]);
}

const meta = await sharp(SOURCE).metadata();
console.log(`[favicons] source ${path.basename(SOURCE)} ${meta.width}x${meta.height}`);

const sizes = [16, 32, 48, 180, 192, 512];
const made = {};
for (const size of sizes) made[size] = await square(size);

await writeFile(path.join(pub, 'favicon.ico'),
  ico([16, 32, 48].map((size) => ({ size, data: made[size] }))));
await writeFile(path.join(pub, 'favicon-16.png'), made[16]);
await writeFile(path.join(pub, 'favicon-32.png'), made[32]);
await writeFile(path.join(pub, 'apple-touch-icon.png'), made[180]);
await writeFile(path.join(pub, 'icon-192.png'), made[192]);
await writeFile(path.join(pub, 'icon-512.png'), made[512]);

await writeFile(
  path.join(pub, 'site.webmanifest'),
  JSON.stringify({
    name: 'African Youth Nexus',
    short_name: 'AYN',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    theme_color: '#5B2D8E',
    background_color: '#ffffff',
    display: 'standalone',
    start_url: '/',
  }, null, 2) + '\n'
);

console.log('[favicons] wrote favicon.ico (16/32/48), favicon-16/32.png, apple-touch-icon.png, icon-192/512.png, site.webmanifest');
