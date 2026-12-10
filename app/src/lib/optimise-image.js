/**
 * Shrink and re-encode a picked image in the browser, before it is uploaded.
 *
 * Why this exists: a photograph taken on a phone is routinely 3–6 MB and
 * 4000px wide. Nothing on this site displays an image wider than about
 * 800px, so without this every visitor downloads several megabytes to look
 * at a 300px portrait — and an administrator would have to know to resize it
 * first, which is exactly the kind of thing nobody remembers to do.
 *
 * Runs entirely on the client (canvas + toBlob), so it needs no server, no
 * dependency and no change to the storage buckets. If anything at all goes
 * wrong — an unsupported format, a browser without WebP encoding, a decode
 * failure — it returns the original file and the upload proceeds as before.
 */

const MAX_EDGE = 1200;
const QUALITY = 0.8;

/** Decode to a bitmap, preferring the fast path where it exists. */
async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      /* fall through to the <img> path */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('decode failed'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * @returns {Promise<{ file: File, before: number, after: number, changed: boolean }>}
 */
export async function optimiseImage(file, { maxEdge = MAX_EDGE, quality = QUALITY } = {}) {
  const unchanged = { file, before: file.size, after: file.size, changed: false };

  // An SVG is already small and resizing it would rasterise it; a GIF may be
  // animated and canvas would flatten it to one frame.
  if (!file.type.startsWith('image/') || /svg|gif/i.test(file.type)) return unchanged;

  try {
    const bitmap = await decode(file);
    const width = bitmap.width || bitmap.naturalWidth;
    const height = bitmap.height || bitmap.naturalHeight;
    if (!width || !height) return unchanged;

    const scale = Math.min(1, maxEdge / Math.max(width, height));
    const outWidth = Math.round(width * scale);
    const outHeight = Math.round(height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = outWidth;
    canvas.height = outHeight;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, outWidth, outHeight);
    bitmap.close?.();

    // WebP first; a browser that cannot encode it silently hands back a PNG,
    // which would be larger than the JPEG we started with, so check the type.
    let blob = await canvasToBlob(canvas, 'image/webp', quality);
    let ext = 'webp';
    if (!blob || blob.type !== 'image/webp') {
      blob = await canvasToBlob(canvas, 'image/jpeg', quality);
      ext = 'jpg';
    }
    if (!blob) return unchanged;

    // Re-encoding a small, already-optimised image can make it bigger.
    if (blob.size >= file.size && scale === 1) return unchanged;

    const base = (file.name.replace(/\.[^.]+$/, '') || 'image').slice(0, 60);
    const out = new File([blob], `${base}.${ext}`, { type: blob.type });
    return { file: out, before: file.size, after: out.size, changed: true };
  } catch {
    return unchanged;
  }
}

/** "2.4 MB" */
export const prettyBytes = (n) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;
