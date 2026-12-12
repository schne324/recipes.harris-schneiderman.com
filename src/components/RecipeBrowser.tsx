import { useEffect, useMemo, useRef, useState } from 'react';
import { FACETS, type FacetKey } from '../content/facets';
import { useDebouncedEffect } from './recipe/hooks';

export interface CardData {
  slug: string;
  title: string;
  subtitle?: string;
  description: string;
  total: { text: string; spoken: string; minSeconds: number };
  courseLabel: string;
  facets: Record<FacetKey, string[]>;
  /** lowercase haystack: title, description, ingredients, keywords, facet labels */
  search: string;
  added: string;
  block: 1 | 2 | 3;
  image?: { src: string; srcset: string; width: number; height: number; alt: string };
}

type Sort = 'newest' | 'az' | 'quickest';
const SORTS: Record<Sort, string> = { newest: 'Newest', az: 'A–Z', quickest: 'Quickest' };
const FACET_ORDER: FacetKey[] = ['course', 'protein', 'cuisine', 'equipment'];

interface Props {
  cards: CardData[];
}

function readUrl() {
  const p = new URLSearchParams(location.search);
  const selected = Object.fromEntries(
    FACET_ORDER.map((k) => [k, new Set((p.get(k) ?? '').split(',').filter(Boolean))]),
  ) as Record<FacetKey, Set<string>>;
  const sort = (p.get('sort') as Sort) in SORTS ? (p.get('sort') as Sort) : 'newest';
  return { q: p.get('q') ?? '', selected, sort };
}

const emptySelection = () =>
  Object.fromEntries(FACET_ORDER.map((k) => [k, new Set<string>()])) as Record<FacetKey, Set<string>>;

export default function RecipeBrowser({ cards }: Props) {
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState(emptySelection);
  const [sort, setSort] = useState<Sort>('newest');
  const [status, setStatus] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const hydrated = useRef(false);

  useEffect(() => {
    const s = readUrl();
    setQ(s.q);
    setSelected(s.selected);
    setSort(s.sort);
    if (Object.values(s.selected).some((set) => set.size)) setFiltersOpen(true);
    hydrated.current = true;
  }, []);

  // Only offer facet values that some recipe actually has, with counts.
  const available = useMemo(() => {
    const out = {} as Record<FacetKey, [string, string, number][]>;
    for (const k of FACET_ORDER) {
      const counts = new Map<string, number>();
      for (const c of cards) for (const v of c.facets[k]) counts.set(v, (counts.get(v) ?? 0) + 1);
      out[k] = Object.keys(FACETS[k].values)
        .filter((v) => counts.has(v))
        .map((v) => [v, FACETS[k].values[v], counts.get(v)!]);
    }
    return out;
  }, [cards]);

  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const activeCount = FACET_ORDER.reduce((n, k) => n + selected[k].size, 0);
  const filtering = terms.length > 0 || activeCount > 0;

  const results = useMemo(() => {
    const list = cards.filter(
      (c) =>
        terms.every((t) => c.search.includes(t)) &&
        // OR within a facet, AND across facets
        FACET_ORDER.every((k) => selected[k].size === 0 || c.facets[k].some((v) => selected[k].has(v))),
    );
    const sorted = [...list];
    if (sort === 'az') sorted.sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === 'quickest') sorted.sort((a, b) => a.total.minSeconds - b.total.minSeconds);
    else sorted.sort((a, b) => b.added.localeCompare(a.added) || a.title.localeCompare(b.title));
    return sorted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, q, selected, sort]);

  // Sync to URL (shareable filtered views)
  useEffect(() => {
    if (!hydrated.current) return;
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    for (const k of FACET_ORDER) if (selected[k].size) p.set(k, [...selected[k]].join(','));
    if (sort !== 'newest') p.set('sort', sort);
    const qs = p.toString();
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
  }, [q, selected, sort]);

  const countText = (n: number) => `${n} ${n === 1 ? 'recipe' : 'recipes'}`;
  useDebouncedEffect(
    () => setStatus(filtering ? `${countText(results.length)} found.` : `Showing all ${countText(results.length)}.`),
    [results.length, filtering, q, activeCount],
    600,
  );

  const toggle = (k: FacetKey, v: string, on: boolean) =>
    setSelected((prev) => {
      const next = { ...prev, [k]: new Set(prev[k]) };
      if (on) next[k].add(v);
      else next[k].delete(v);
      return next;
    });

  const clearAll = () => {
    setQ('');
    setSelected(emptySelection());
  };

  return (
    <div>
      <search className="needs-js block rounded-card bg-surface p-5 sm:p-7">
        <form onSubmit={(e) => e.preventDefault()} className="space-y-5">
          <div>
            <label htmlFor="recipe-search" className="mb-2 block text-lg font-bold">
              Search recipes
            </label>
            <div className="relative">
              <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <input
                id="recipe-search"
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                autoComplete="off"
                aria-describedby="search-hint"
                className="h-14 w-full rounded-full border-2 border-border bg-raised pr-5 pl-12 text-lg placeholder:text-muted"
              />
            </div>
            <p id="search-hint" className="mt-2 text-sm text-muted">
              Searches titles, ingredients and keywords.
            </p>
          </div>

          <details className="group" open={filtersOpen} onToggle={(e) => setFiltersOpen(e.currentTarget.open)}>
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full border-2 border-ink bg-raised px-5 font-bold [&::-webkit-details-marker]:hidden">
              <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" className="motion-ok:transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M9 6l6 6-6 6" />
              </svg>
              Filters
              {activeCount > 0 && (
                <span className="tnum rounded-full bg-ink px-2 text-sm text-bg">
                  {activeCount}
                  <span className="sr-only"> active</span>
                </span>
              )}
            </summary>
            <div className="mt-5 space-y-5">
            {FACET_ORDER.filter((k) => available[k].length > 1 || selected[k].size > 0).map((k) => (
              <fieldset key={k}>
                <legend className="mb-2 eyebrow text-muted">{FACETS[k].label}</legend>
                <div className="flex flex-wrap gap-2">
                  {available[k].map(([v, label, count]) => {
                    const on = selected[k].has(v);
                    return (
                      <label key={v} className="relative cursor-pointer">
                        <input
                          type="checkbox"
                          className="peer absolute inset-0 size-full cursor-pointer opacity-0"
                          checked={on}
                          // Explicit name: Chrome adds a stray space before the comma when it's built from the flex children.
                          aria-label={`${label}, ${count} ${count === 1 ? 'recipe' : 'recipes'}`}
                          onChange={(e) => toggle(k, v, e.target.checked)}
                        />
                        <span
                          className={`flex min-h-11 items-center gap-1.5 rounded-full border-2 px-4 font-semibold peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-accent ${
                            on ? 'border-ink bg-ink text-bg' : 'border-border bg-raised text-ink hover:border-ink'
                          }`}
                        >
                          {on && <span aria-hidden="true">✓</span>}
                          {label}
                          <span className={`tnum text-sm ${on ? '' : 'text-muted'}`}>{count}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
            </div>
          </details>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <label htmlFor="recipe-sort" className="mb-2 block eyebrow text-muted">
                Sort by
              </label>
              {/* Native arrow hidden so the chevron can sit inset from the edge */}
              <span className="relative inline-flex">
                <select
                  id="recipe-sort"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as Sort)}
                  className="h-11 appearance-none rounded-control border-2 border-border bg-raised pr-10 pl-3 font-semibold"
                >
                  {Object.entries(SORTS).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  width="16"
                  height="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </span>
            </div>
            {filtering && (
              <button type="button" onClick={clearAll} className="inline-flex min-h-11 items-center rounded-full border-2 border-ink px-5 font-bold">
                Clear search and filters
              </button>
            )}
          </div>
        </form>
      </search>

      <div role="status" className="sr-only">
        {status}
      </div>

      <section aria-labelledby="all-heading" className="mt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="all-heading" className="text-2xl font-extrabold">
            {filtering ? 'Matching recipes' : 'All recipes'}
          </h2>
          <p className="tnum font-semibold text-muted" aria-hidden="true">
            {countText(results.length)}
          </p>
        </div>
        {results.length ? (
          <CardGrid cards={results} />
        ) : (
          <div className="mt-6 rounded-card border-2 border-dashed border-border p-8 text-center">
            <p className="font-display text-xl font-bold">No recipes match.</p>
            <p className="mt-2 text-muted">Try fewer filters or a different word.</p>
            <button type="button" onClick={clearAll} className="mt-4 inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-bold text-accent-ink">
              Clear search and filters
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function CardGrid({ cards }: { cards: CardData[] }) {
  return (
    <ul role="list" className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((c) => (
        <li key={c.slug}>
          <RecipeCard c={c} />
        </li>
      ))}
    </ul>
  );
}

export function RecipeCard({ c }: { c: CardData }) {
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-card bg-surface shadow-card motion-ok:transition-transform motion-ok:hover:-translate-y-0.5 has-[a:focus-visible]:outline-3 has-[a:focus-visible]:outline-offset-3 has-[a:focus-visible]:outline-accent">
      {c.image ? (
        <img
          src={c.image.src}
          srcSet={c.image.srcset}
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          width={c.image.width}
          height={c.image.height}
          alt=""
          loading="lazy"
          decoding="async"
          className="aspect-[4/3] w-full object-cover"
        />
      ) : (
        <div aria-hidden="true" className={`tone-${c.block} flex aspect-[4/3] items-end p-5`}>
          <span className="display line-clamp-3 text-[clamp(2rem,6vw,3.25rem)] break-words hyphens-auto">{c.title}</span>
        </div>
      )}
      <div className="flex flex-1 flex-col gap-2 p-5">
        <h3 className="text-xl font-bold">
          <a href={`/recipes/${c.slug}/`} className="text-ink no-underline after:absolute after:inset-0 group-hover:underline focus-visible:outline-none">
            {c.title}
          </a>
        </h3>
        {c.subtitle && <p className="-mt-1 text-sm font-semibold text-muted">{c.subtitle}</p>}
        <p className="line-clamp-2 text-muted">{c.description}</p>
        <p className="mt-auto flex flex-wrap gap-x-3 pt-2 text-sm font-semibold">
          <span>
            <span className="sr-only">Total time: </span>
            <span aria-hidden="true">⏱ {c.total.text}</span>
            <span className="sr-only">{c.total.spoken}.</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <span className="sr-only">Course: </span>
            {c.courseLabel}
          </span>
        </p>
      </div>
    </article>
  );
}
