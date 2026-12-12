import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/styles/global.css';
import { api, type RecipeSummary } from './api';
import { RecipeForm } from './RecipeForm';

type Route = { name: 'new' } | { name: 'edit'; slug: string } | { name: 'home' };

function parseRoute(): Route {
  const h = location.hash.replace(/^#\/?/, '');
  if (h === 'new') return { name: 'new' };
  const m = h.match(/^edit\/([a-z0-9-]+)$/);
  if (m) return { name: 'edit', slug: m[1] };
  return { name: 'home' };
}

const UNSAVED = 'You have unsaved changes. Leave without saving?';

function App() {
  const [route, setRoute] = useState<Route>(parseRoute);
  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);
  const [filter, setFilter] = useState('');
  const [message, setMessage] = useState('');
  const [flash, setFlash] = useState<string | undefined>();
  const dirty = useRef(false);
  const lastHash = useRef(location.hash);

  const announce = useCallback((m: string) => {
    setMessage('');
    window.setTimeout(() => setMessage(m), 60);
  }, []);
  const setDirty = useCallback((d: boolean) => {
    dirty.current = d;
  }, []);
  const refresh = useCallback(() => api.list().then(setRecipes), []);

  useEffect(() => {
    void refresh();
    const onHash = () => {
      if (dirty.current && !confirm(UNSAVED)) {
        history.replaceState(null, '', lastHash.current || '#/');
        return;
      }
      dirty.current = false;
      lastHash.current = location.hash;
      setRoute(parseRoute());
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener('hashchange', onHash);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [refresh]);

  // Move focus to the page heading on route change (SPA navigation).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = window.setTimeout(() => document.getElementById('editor-heading')?.focus(), 50);
    return () => clearTimeout(t);
  }, [route]);

  useEffect(() => {
    const title =
      route.name === 'new' ? 'New recipe' : route.name === 'edit' ? recipes.find((r) => r.slug === route.slug)?.title ?? route.slug : 'Recipes';
    document.title = `${title} · Recipe admin`;
  }, [route, recipes]);

  const go = (hash: string) => {
    location.hash = hash;
  };
  const shown = recipes.filter((r) => r.title.toLowerCase().includes(filter.toLowerCase()));
  const current = route.name === 'edit' ? route.slug : route.name;
  const navLink = (active: boolean) =>
    `flex min-h-11 items-center rounded-control px-3 font-semibold no-underline ${active ? 'bg-ink text-bg' : 'text-ink hover:bg-surface'}`;

  return (
    <>
      <a
        href="#main"
        onClick={(e) => {
          // Hash routing: don't navigate, just move focus.
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
        className="sr-only-focusable fixed top-3 left-3 z-50 rounded-control bg-ink px-4 py-3 font-semibold text-bg no-underline">
        Skip to editor
      </a>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink px-5 py-3">
        <p className="font-display text-2xl font-black">
          Recipe admin<span className="text-accent">.</span>{' '}
          <span className="font-sans text-sm font-semibold text-muted">local only · writes to src/content/recipes</span>
        </p>
        <a href="http://localhost:4321/" target="_blank" rel="noreferrer" className="font-semibold">
          Open local site<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </header>
      <div className="grid min-h-[calc(100dvh-4rem)] lg:grid-cols-[17rem_1fr]">
        <nav aria-label="Recipes" className="border-b-2 border-ink p-4 lg:border-r-2 lg:border-b-0">
          <ul role="list" className="space-y-1">
            <li>
              <a href="#/new" className={navLink(current === 'new')} aria-current={current === 'new' ? 'page' : undefined}>
                + New recipe
              </a>
            </li>
          </ul>
          <div className="mt-5">
            <label htmlFor="nav-filter" className="mb-1 block text-xs font-bold tracking-wider text-muted uppercase">
              Filter recipes
            </label>
            <input id="nav-filter" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} className="h-11 w-full rounded-control border-2 border-border bg-raised px-3" />
          </div>
          <h2 className="mt-5 mb-1 text-xs font-bold tracking-wider text-muted uppercase" id="all-recipes">
            All recipes ({shown.length})
          </h2>
          <ul role="list" aria-labelledby="all-recipes" className="space-y-1 lg:max-h-[calc(100dvh-20rem)] lg:overflow-y-auto">
            {shown.map((r) => (
              <li key={r.slug}>
                <a href={`#/edit/${r.slug}`} className={navLink(current === r.slug)} aria-current={current === r.slug ? 'page' : undefined}>
                  {r.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <main id="main" tabIndex={-1} className="min-w-0 p-5 sm:p-8">
          {route.name === 'home' && (
            <div className="max-w-2xl space-y-4">
              <h1 id="editor-heading" tabIndex={-1} className="font-display text-[2.5rem] leading-none font-black">
                Recipes
              </h1>
              <p>Pick a recipe to edit, or start a new one. Saving validates the recipe and writes its Markdown file; “Save and commit” also commits it to git.</p>
              <a href="#/new" className="inline-flex min-h-12 items-center rounded-full bg-accent px-6 font-bold text-accent-ink no-underline">
                + New recipe
              </a>
            </div>
          )}
          {(route.name === 'new' || route.name === 'edit') && (
            <RecipeForm
              key={route.name === 'edit' ? route.slug : 'new'}
              slug={route.name === 'edit' ? route.slug : undefined}
              recipes={recipes}
              announce={announce}
              setDirty={setDirty}
              flash={flash}
              consumeFlash={() => setFlash(undefined)}
              onSaved={(slug, msg) => {
                void refresh();
                if (route.name === 'new') {
                  dirty.current = false;
                  setFlash(msg);
                  go(`#/edit/${slug}`);
                }
              }}
              onDeleted={() => {
                void refresh();
                go('#/');
              }}
            />
          )}
        </main>
      </div>
      <div role="status" aria-live="polite" className="sr-only">
        {message}
      </div>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
