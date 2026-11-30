import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Run a `{ data, error }` loader and track the four states a section can be
 * in. Sections render from the database, so each needs to distinguish "still
 * loading" from "loaded and genuinely empty" — otherwise an empty table and a
 * failed request look identical.
 *
 * `reload` re-runs it, for a retry button or after a write.
 */
export function useRemote(loader, deps = []) {
  const [state, setState] = useState('loading');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  // The loader is usually an inline arrow, so pin it to the caller's deps
  // rather than its own identity or this re-runs on every render.
  const run = useCallback(loader, deps); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    setState('loading');
    const { data: rows, error: err } = await run();
    if (err) {
      setError(err);
      setState('error');
      return;
    }
    setData(rows);
    setState(Array.isArray(rows) && rows.length === 0 ? 'empty' : 'ready');
  }, [run]);

  useEffect(() => {
    let active = true;
    (async () => {
      setState('loading');
      const { data: rows, error: err } = await run();
      if (!active) return;
      if (err) {
        setError(err);
        setState('error');
        return;
      }
      setData(rows);
      setState(Array.isArray(rows) && rows.length === 0 ? 'empty' : 'ready');
    })();
    return () => {
      active = false;
    };
  }, [run]);

  return { state, data, error, reload: load };
}

const reduceMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Adds `is-in` once the element scrolls into view. */
export function useReveal(delay = 0) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (reduceMotion() || !('IntersectionObserver' in window)) {
      el.classList.add('is-in');
      return;
    }

    if (delay) el.style.transitionDelay = `${delay}ms`;

    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        el.classList.add('is-in');
        io.disconnect();
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    io.observe(el);
    return () => io.disconnect();
  }, [delay]);

  return ref;
}

/** Counts up to `target` when scrolled into view. */
export function useCountUp(target, duration = 1600) {
  const ref = useRef(null);
  const [value, setValue] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (reduceMotion() || !('IntersectionObserver' in window)) {
      setValue(target);
      return;
    }

    let raf;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();

        const start = performance.now();
        const tick = (now) => {
          const p = Math.min((now - start) / duration, 1);
          setValue(Math.round(target * (1 - Math.pow(1 - p, 3)))); // easeOutCubic
          if (p < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.5 }
    );

    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [target, duration]);

  return [ref, value];
}

/** Cycles an index on an interval; pauses for reduced motion. */
export function useInterval(length, ms) {
  const [i, setI] = useState(0);

  useEffect(() => {
    if (length < 2 || reduceMotion()) return;
    const id = setInterval(() => setI((n) => (n + 1) % length), ms);
    return () => clearInterval(id);
  }, [length, ms]);

  return i;
}
