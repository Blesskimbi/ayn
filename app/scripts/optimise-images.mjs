/**
 * Shrink the photographs that ship with the site, and write a manifest the
 * app uses to serve the right size to each screen.
 *
 *   npm run images --prefix app
 *
 * Run it by hand after adding or replacing a file in public/img. It is NOT
 * part of `npm run build`: the results are committed, so the deploy stays
 * fast and the exact bytes that were reviewed are the bytes that ship.
 * (Photographs uploaded later through the admin console are optimised in the
 * browser instead — see src/lib/optimise-image.js.)
 *
 * For each source image it writes, next to the original:
 *
 *   name-400.webp   name-800.webp   name-1600.webp   (only sizes <= source)
 *
 * and rewrites the original in place at a sane maximum width, so the JPEG
 * fallback is not a 2048px original either. Git keeps the untouched
 * originals in history.
 *
 * The manifest (src/data/image-variants.json) records the variants and the
 * intrinsic dimensions, which is what lets <Img> set width and height and
 * stop the page shifting as photographs arrive.
 */
import { readdir, stat, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, '..');
const imgDir = path.join(appDir, 'public', 'img');
const manifestPath = path.join(appDir, 'src', 'data', 'image-variants.json');

/** Widths worth generating. Anything wider than the source is skipped. */
const WIDTHS = [400, 800, 1600];
/** Nothing on the site is displayed wider than this, so stop storing it. */
const MAX_ORIGINAL = 1600;
const QUALITY = { webp: 74, jpeg: 80 };

const RASTER = /\.(jpe?g|png)$/i;

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (RASTER.test(entry.name)) yield full;
  }
}

const webName = (file) => '/' + path.relative(path.join(appDir, 'public'), file).split(path.sep).join('/');

async function main() {
  const manifest = {};
  let savedBytes = 0;
  let count = 0;

  for await (const file of walk(imgDir)) {
    // Skip anything this script produced on an earlier run.
    if (/-(400|800|1600)\.webp$/i.test(file)) continue;

    const before = (await stat(file)).size;
    const source = sharp(file, { failOn: 'none' });
    const meta = await source.metadata();
    if (!meta.width || !meta.height) continue;

    const base = file.replace(/\.[^.]+$/, '');
    const variants = [];

    for (const width of WIDTHS) {
      if (width > meta.width) continue;
      const out = `${base}-${width}.webp`;
      await sharp(file)
        .rotate() // honour EXIF orientation before resizing
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: QUALITY.webp })
        .toFile(out);
      variants.push({ width, src: webName(out) });
    }

    // The fixed steps leave a gap whenever the source sits between two of
    // them — a 736px-wide photo would only get a 400px variant, which looks
    // soft behind the hero. Add the source's own width as the top step.
    const native = Math.min(meta.width, MAX_ORIGINAL);
    const widest = variants.reduce((max, v) => Math.max(max, v.width), 0);
    if (widest < native) {
      const out = `${base}-${native}.webp`;
      await sharp(file)
        .rotate()
        .resize({ width: native, withoutEnlargement: true })
        .webp({ quality: QUALITY.webp })
        .toFile(out);
      variants.push({ width: native, src: webName(out) });
    }

    // Rewrite the fallback so it is not a 2048px original.
    let fallbackWidth = meta.width;
    let fallbackHeight = meta.height;
    if (meta.width > MAX_ORIGINAL) {
      const tmp = `${base}.tmp`;
      const pipeline = sharp(file).rotate().resize({ width: MAX_ORIGINAL, withoutEnlargement: true });
      const encoded = /\.png$/i.test(file)
        ? pipeline.png({ compressionLevel: 9 })
        : pipeline.jpeg({ quality: QUALITY.jpeg, mozjpeg: true });
      const info = await encoded.toFile(tmp);
      await rm(file);
      await (await import('node:fs/promises')).rename(tmp, file);
      fallbackWidth = info.width;
      fallbackHeight = info.height;
    }

    const after = (await stat(file)).size;
    savedBytes += before - after;
    count += 1;

    manifest[webName(file)] = {
      width: fallbackWidth,
      height: fallbackHeight,
      variants: variants.sort((a, b) => a.width - b.width),
    };
  }

  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(
    `[images] ${count} source image(s) processed, `
    + `${(savedBytes / 1024 / 1024).toFixed(1)} MB saved on the fallbacks, `
    + `manifest written to src/data/image-variants.json`
  );
}

main().catch((err) => {
  console.error('[images] failed:', err?.stack || err);
  process.exit(1);
});
