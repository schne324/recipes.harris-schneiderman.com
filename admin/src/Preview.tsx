import { useEffect, useRef, useState } from 'react';
import type { RecipeData } from '../../src/content/schema';

/**
 * Live preview: the real site components render inside an iframe, so the site's responsive
 * breakpoints follow the preview pane's width rather than the admin window's.
 */
export function Preview({
  slug,
  data,
  notes,
  errorCount,
  imageVersion,
}: {
  slug: string;
  data?: RecipeData;
  notes: string;
  errorCount: number;
  imageVersion: number;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin === location.origin && e.data?.type === 'preview-ready') setReady(true);
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  useEffect(() => {
    if (!ready || !data) return;
    const t = window.setTimeout(
      () => frame.current?.contentWindow?.postMessage({ type: 'preview', slug: slug || 'new-recipe', data, notes, imageVersion }, location.origin),
      200,
    );
    return () => clearTimeout(t);
  }, [ready, data, notes, slug, imageVersion]);

  return (
    <section aria-labelledby="preview-heading" className="min-w-0 2xl:sticky 2xl:top-4 2xl:self-start">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="preview-heading" className="font-display text-2xl font-extrabold">
          Live preview
        </h2>
        <button type="button" aria-expanded={open} aria-controls="preview-frame-wrap" className="inline-flex min-h-11 items-center rounded-full border-2 border-ink px-4 font-semibold" onClick={() => setOpen((o) => !o)}>
          {open ? 'Hide' : 'Show'} preview
        </button>
      </div>
      <p className="mt-1 text-sm text-muted" aria-live="polite">
        {data ? 'Updates as you type.' : `Paused: fix ${errorCount} ${errorCount === 1 ? 'problem' : 'problems'} to update the preview.`}
      </p>
      <div id="preview-frame-wrap" hidden={!open} className="mt-3 overflow-hidden rounded-card border-2 border-ink">
        <iframe ref={frame} src="/preview.html" title="Live preview of the recipe page" className="h-[85dvh] w-full bg-bg" />
      </div>
    </section>
  );
}
