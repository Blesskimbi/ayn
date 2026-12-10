import variants from '../data/image-variants.json';

/**
 * A photograph that ships with the site, served at a sensible size.
 *
 * scripts/optimise-images.mjs writes a WebP at 400/800/1600 next to every
 * source file and records them in image-variants.json. This reads that
 * manifest and emits a <picture> so a phone downloads the 400px copy (tens of
 * kilobytes) instead of the full-size original (hundreds).
 *
 * Two deliberate details:
 *
 * - `width`/`height` come from the manifest, so the browser reserves the
 *   right box before the bytes arrive and the page does not shift.
 * - <picture> is `display: contents` in the stylesheet, so it adds no box of
 *   its own and every existing grid, flex and object-fit rule written against
 *   the <img> keeps working untouched.
 *
 * An image that is not in the manifest — anything uploaded through the admin
 * console, which lives in Supabase storage — renders as a plain <img>. That
 * path is already optimised in the browser at upload time.
 */
export function Img({
  src,
  alt = '',
  sizes = '100vw',
  className,
  loading = 'lazy',
  fetchPriority,
  ...rest
}) {
  const entry = src ? variants[src] : null;

  const img = (
    <img
      src={src}
      alt={alt}
      className={className}
      loading={loading}
      decoding="async"
      {...(fetchPriority ? { fetchpriority: fetchPriority } : {})}
      {...(entry ? { width: entry.width, height: entry.height } : {})}
      {...rest}
    />
  );

  if (!entry || entry.variants.length === 0) return img;

  return (
    <picture>
      <source
        type="image/webp"
        sizes={sizes}
        srcSet={entry.variants.map((v) => `${v.src} ${v.width}w`).join(', ')}
      />
      {img}
    </picture>
  );
}

/**
 * The widest WebP variant of a bundled image, for the places a <picture>
 * cannot reach — the hero, whose slides are CSS background-images.
 *
 * Deterministic: it never reads the viewport, so the prerendered HTML and
 * the browser's first render agree. Falls back to the original path for
 * anything not in the manifest.
 */
export function widestWebp(src) {
  return variantAtLeast(src, Infinity);
}

/**
 * The smallest WebP variant at least `width` wide, or the widest there is.
 * Used for CSS background images, where the browser cannot choose for us.
 */
export function variantAtLeast(src, width) {
  const entry = src ? variants[src] : null;
  if (!entry || entry.variants.length === 0) return src;
  const fit = entry.variants.find((v) => v.width >= width);
  return (fit ?? entry.variants[entry.variants.length - 1]).src;
}
