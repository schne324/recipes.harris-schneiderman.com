import { marked } from 'marked';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/styles/global.css';
import RecipeBody from '../../src/components/recipe/RecipeBody';
import type { RecipeData } from '../../src/content/schema';
import { buildRecipeView } from '../../src/lib/recipe-view';

interface Msg {
  slug: string;
  data: RecipeData;
  notes: string;
  imageVersion: number;
}

function App() {
  const [msg, setMsg] = useState<Msg | null>(null);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data?.type !== 'preview') return;
      setMsg(e.data as Msg);
    };
    window.addEventListener('message', onMsg);
    parent.postMessage({ type: 'preview-ready' }, location.origin);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  if (!msg) return <p className="p-6 text-muted">Waiting for a valid recipe…</p>;
  const { image, ...rest } = msg.data;
  const view = buildRecipeView(msg.slug, rest);
  const notesHtml = msg.notes.trim() ? (marked.parse(msg.notes, { async: false }) as string) : undefined;

  return (
    // Not a <main>: this document is embedded in the admin, which has its own main landmark.
    <div className="pb-10">
      <div className="mx-auto mt-4 max-w-7xl px-5 sm:px-8">
        <div className={`grid overflow-hidden rounded-card tone-1 ${image ? 'md:grid-cols-[1.15fr_1fr]' : ''}`}>
          <div className="flex flex-col justify-end gap-4 p-6 sm:p-10">
            <p className="eyebrow">{[view.labels.course, view.labels.cuisine, ...view.labels.protein].filter(Boolean).join(' · ')}</p>
            <h1 className="display text-display break-words hyphens-auto">{view.title}</h1>
            {view.subtitle && <p className="font-display text-xl font-semibold sm:text-2xl">{view.subtitle}</p>}
            <p className="max-w-[52ch] text-lg">{view.description}</p>
          </div>
          {image && (
            <img
              src={`/__admin/image/${msg.slug}?v=${msg.imageVersion}`}
              alt={image.decorative ? '' : image.alt}
              className="aspect-[4/3] h-full w-full object-cover md:aspect-auto"
            />
          )}
        </div>
      </div>
      <div className="mt-6">
        <RecipeBody recipe={view} notesHtml={notesHtml} preview />
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
