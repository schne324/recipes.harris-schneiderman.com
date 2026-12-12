import { useEffect, useMemo, useRef, useState } from 'react';
import type { RecipeView } from '../../lib/recipe-view';
import { formatClock } from '../../lib/time';
import { CookMode } from './CookMode';
import { useAnnouncer, useDebouncedEffect, usePersistentSet, useTimers, useWakeLock } from './hooks';
import { IngredientList, LiveRegions, Spoken, StepContent, StepTimer } from './parts';

interface Props {
  recipe: RecipeView;
  /** Rendered Markdown body (Notes), trusted: it comes from our own repo. */
  notesHtml?: string;
  /** Admin preview: don't persist state or touch the URL. */
  preview?: boolean;
}

const MAX_SERVINGS = 99;

export default function RecipeBody({ recipe, notesHtml, preview = false }: Props) {
  const [polite, assertive, announce] = useAnnouncer();
  const ns = preview ? `preview:${recipe.slug}` : `hc:${recipe.slug}`;

  // ----- Servings scaler -----
  const [servings, setServings] = useState(recipe.servings);
  const [draft, setDraft] = useState(String(recipe.servings));
  useEffect(() => {
    setServings(recipe.servings);
    setDraft(String(recipe.servings));
  }, [recipe.servings]);
  const factor = servings / recipe.servings;
  const commitServings = (n: number) => {
    const clamped = Math.min(MAX_SERVINGS, Math.max(1, Math.round(n)));
    setServings(clamped);
    setDraft(String(clamped));
  };
  useDebouncedEffect(
    () =>
      announce(
        servings === recipe.servings
          ? `Back to the original ${servings} ${recipe.yieldLabel}. Ingredient amounts updated.`
          : `Scaled to ${servings} ${recipe.yieldLabel}. Ingredient amounts updated.`,
      ),
    [servings],
    700,
  );

  // ----- Checkoff -----
  const [checkedIng, toggleIng, clearIng] = usePersistentSet(`${ns}:ingredients`);
  const [doneSteps, toggleStep, clearSteps] = usePersistentSet(`${ns}:steps`);
  const anyChecked = checkedIng.size > 0 || doneSteps.size > 0;

  // ----- Timers -----
  const timerDefs = useMemo(
    () => recipe.steps.filter((s) => s.timer).map((s) => ({ id: s.id, label: s.timer!.label, duration: s.timer!.seconds })),
    [recipe.steps],
  );
  const timers = useTimers(`${ns}:timers`, timerDefs, announce);
  const activeTimers = Object.values(timers.timers).filter((t) => t.status !== 'idle');

  // ----- Wake lock + cook mode -----
  const wake = useWakeLock(announce);
  const [cookOpen, setCookOpen] = useState(false);
  const [cookIndex, setCookIndex] = useState(0);
  const wakeBeforeCook = useRef(false);

  const openCook = (i?: number) => {
    const firstUndone = recipe.steps.findIndex((s) => !doneSteps.has(s.id));
    setCookIndex(i ?? Math.max(0, firstUndone));
    wakeBeforeCook.current = wake.on;
    if (wake.supported && !wake.on) void wake.set(true, true);
    setCookOpen(true);
    if (!preview) history.replaceState(null, '', '#cook');
  };
  const closeCook = () => {
    setCookOpen(false);
    if (wake.supported && !wakeBeforeCook.current) void wake.set(false);
    if (!preview && location.hash === '#cook') history.replaceState(null, '', location.pathname + location.search);
  };
  // Open from a #cook link, on load or on a same-page hash change.
  const openCookRef = useRef(openCook);
  openCookRef.current = openCook;
  useEffect(() => {
    if (preview) return;
    const check = () => location.hash === '#cook' && openCookRef.current();
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, [preview]);

  const resetChecks = () => {
    clearIng();
    clearSteps();
    announce('All checkmarks cleared.');
  };

  const factBox = 'rounded-card bg-surface px-5 py-4';
  const factLabel = 'eyebrow text-muted';
  const factValue = 'mt-1 font-display text-xl font-bold [font-variation-settings:"SOFT"_100]';
  const pillBtn = 'inline-flex min-h-12 items-center gap-2 rounded-full px-5 font-bold';

  return (
    <div className={activeTimers.length ? 'pb-28' : ''}>
      {/* ---------- At a glance ---------- */}
      <section aria-label="At a glance" className="mx-auto max-w-7xl px-5 sm:px-8">
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className={factBox}>
            <dt className={factLabel}>Total time</dt>
            <dd className={factValue}>
              <Spoken v={recipe.time.total} />
            </dd>
            {(recipe.time.prep || recipe.time.cook) && (
              <dd className="mt-1 text-sm text-muted">
                {recipe.time.prep && (
                  <>
                    Prep <Spoken v={recipe.time.prep} />
                  </>
                )}
                {recipe.time.prep && recipe.time.cook && ' · '}
                {recipe.time.cook && (
                  <>
                    Cook <Spoken v={recipe.time.cook} />
                  </>
                )}
              </dd>
            )}
          </div>
          {recipe.heat && (
            <div className={factBox}>
              <dt className={factLabel}>Heat</dt>
              <dd className={factValue}>{recipe.heat.method}</dd>
              <dd className="mt-1 text-sm text-muted">
                <Spoken v={recipe.heat.temp} />
              </dd>
            </div>
          )}
          {recipe.doneAt && (
            <div className={factBox}>
              <dt className={factLabel}>Done at</dt>
              <dd className={factValue}>
                <Spoken v={{ text: recipe.doneAt.text.replace(/ \(.*\)$/, ''), spoken: recipe.doneAt.spoken }} />
              </dd>
              <dd className="mt-1 text-sm text-muted" aria-hidden="true">
                {recipe.doneAt.text.match(/\((.*)\)$/)?.[1]}
              </dd>
            </div>
          )}
          <div className={`${factBox} col-span-2 md:col-span-1`}>
            <dt className={factLabel}>
              <label htmlFor="servings">{recipe.yieldLabel === 'servings' ? 'Serves' : `Makes (${recipe.yieldLabel})`}</label>
            </dt>
            <dd className="mt-1 flex items-center gap-2">
              <button
                type="button"
                aria-label={`Decrease ${recipe.yieldLabel}`}
                aria-disabled={servings <= 1}
                onClick={() => servings > 1 && commitServings(servings - 1)}
                className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-ink text-xl font-bold aria-disabled:cursor-not-allowed aria-disabled:border-border aria-disabled:text-muted"
              >
                <span aria-hidden="true">−</span>
              </button>
              <input
                id="servings"
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_SERVINGS}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  const n = Number(e.target.value);
                  if (e.target.value !== '' && Number.isFinite(n) && n >= 1 && n <= MAX_SERVINGS) setServings(Math.round(n));
                }}
                onBlur={() => commitServings(Number(draft) || recipe.servings)}
                className="tnum h-11 w-16 rounded-control border-2 border-border bg-raised text-center font-display text-xl font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
              />
              <button
                type="button"
                aria-label={`Increase ${recipe.yieldLabel}`}
                aria-disabled={servings >= MAX_SERVINGS}
                onClick={() => servings < MAX_SERVINGS && commitServings(servings + 1)}
                className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-ink text-xl font-bold aria-disabled:cursor-not-allowed aria-disabled:border-border aria-disabled:text-muted"
              >
                <span aria-hidden="true">+</span>
              </button>
            </dd>
            {servings !== recipe.servings && (
              <dd className="mt-1 text-sm text-muted">
                Scaled from {recipe.servings}.{' '}
                <button type="button" className="font-semibold text-accent underline" onClick={() => commitServings(recipe.servings)}>
                  Reset<span className="sr-only"> to {recipe.servings} {recipe.yieldLabel}</span>
                </button>
              </dd>
            )}
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => openCook()} className={`${pillBtn} bg-accent text-accent-ink`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
            Start cook mode
          </button>
          {wake.supported && (
            <label className={`${pillBtn} cursor-pointer border-2 border-ink`}>
              <input
                type="checkbox"
                className="size-5 accent-[var(--accent)]"
                checked={wake.on}
                onChange={(e) => void wake.set(e.target.checked)}
              />
              Keep screen on
            </label>
          )}
          {anyChecked && (
            <button type="button" onClick={resetChecks} className={`${pillBtn} border-2 border-border text-ink`}>
              Clear checkmarks
            </button>
          )}
        </div>
      </section>

      {/* ---------- Ingredients + steps ---------- */}
      <div className="mx-auto mt-12 grid max-w-7xl gap-x-12 gap-y-10 px-5 sm:px-8 lg:grid-cols-[minmax(19rem,25rem)_1fr]">
        <section aria-labelledby="ingredients-heading" className="lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto lg:pr-2">
          <a href="#steps-heading" className="mb-4 inline-block font-semibold lg:hidden">
            Jump to steps
          </a>
          <div className="rounded-card bg-surface p-5 sm:p-6">
            <h2 id="ingredients-heading" className="text-2xl font-extrabold">
              Ingredients
            </h2>
            <p className="mt-1 text-sm text-muted">
              For {servings} {recipe.yieldLabel}
              {servings !== recipe.servings && ' (scaled)'}
            </p>
            <div className="mt-4">
              <IngredientList
                groups={recipe.ingredients}
                factor={factor}
                checked={checkedIng}
                onToggle={toggleIng}
                idPrefix="ing-"
                headingLevel={3}
              />
            </div>
          </div>
        </section>

        <div className="min-w-0">
          <section aria-labelledby="steps-heading">
            <h2 id="steps-heading" className="text-2xl font-extrabold scroll-mt-6">
              Steps
            </h2>
            <ol role="list" className="mt-6 space-y-8">
              {recipe.steps.map((s) => {
                const done = doneSteps.has(s.id);
                return (
                  <li key={s.id} id={s.id} className="grid scroll-mt-6 grid-cols-[2.75rem_1fr] gap-x-4 sm:grid-cols-[3.5rem_1fr]">
                    <span
                      className={`display grid size-11 place-items-center rounded-full text-xl sm:size-14 sm:text-2xl ${
                        done ? 'bg-surface text-muted' : 'bg-ink text-bg'
                      }`}
                    >
                      <span className="sr-only">Step </span>
                      {done ? (
                        <>
                          <span aria-hidden="true">✓</span>
                          <span className="sr-only">{s.n}, done</span>
                        </>
                      ) : (
                        s.n
                      )}
                    </span>
                    <div className={`min-w-0 pt-1 sm:pt-3 ${done ? 'text-muted' : ''}`}>
                      <StepContent step={s} />
                      <div className="mt-4 flex flex-wrap items-center gap-3">
                        {s.timer && <StepTimer step={s} api={timers} />}
                        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-2 font-semibold">
                          <input
                            type="checkbox"
                            className="size-5 accent-[var(--accent)]"
                            checked={done}
                            onChange={(e) => toggleStep(s.id, e.target.checked)}
                          />
                          Done<span className="sr-only"> with step {s.n}</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => openCook(s.n - 1)}
                          className="inline-flex min-h-11 items-center rounded-full px-2 text-sm font-semibold text-accent underline"
                        >
                          Cook from here<span className="sr-only">, step {s.n}</span>
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          {notesHtml && (
            <section aria-labelledby="notes-heading" className="mt-14 border-t-2 border-ink pt-8">
              <h2 id="notes-heading" className="text-2xl font-extrabold">
                Notes
              </h2>
              <div className="notes mt-4 max-w-[68ch] space-y-4" dangerouslySetInnerHTML={{ __html: notesHtml }} />
            </section>
          )}

          {recipe.source && (
            <p className="mt-10 text-sm text-muted">
              Adapted from{' '}
              {recipe.source.url ? <a href={recipe.source.url}>{recipe.source.name}</a> : recipe.source.name}.
            </p>
          )}
        </div>
      </div>

      {/* ---------- Active timers tray ---------- */}
      {activeTimers.length > 0 && !cookOpen && (
        <section
          aria-label="Active timers"
          className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-ink bg-raised/95 px-4 py-3 backdrop-blur sm:inset-x-auto sm:right-4 sm:bottom-4 sm:rounded-card sm:border-2 sm:shadow-card"
        >
          <ul role="list" className="flex flex-wrap gap-x-5 gap-y-2">
            {activeTimers.map((t) => (
              <li key={t.id} className="flex items-center gap-3">
                <a href={`#${t.id}`} className="font-semibold">
                  {t.label}
                </a>
                <span className={`tnum font-bold ${t.status === 'done' ? 'text-accent' : ''}`} aria-hidden="true">
                  {t.status === 'done' ? 'Done!' : formatClock(timers.remaining(t))}
                  {t.status === 'paused' && ' (paused)'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <CookMode
        recipe={recipe}
        open={cookOpen}
        index={cookIndex}
        setIndex={setCookIndex}
        onClose={closeCook}
        factor={factor}
        servings={servings}
        checked={checkedIng}
        onToggleIngredient={toggleIng}
        timers={timers}
        wake={wake}
        announce={announce}
        live={{ polite: cookOpen ? polite : '', assertive: cookOpen ? assertive : '' }}
      />

      {/* Content outside a modal dialog is inert, so while cook mode is open its own regions speak. */}
      <LiveRegions polite={cookOpen ? '' : polite} assertive={cookOpen ? '' : assertive} />
    </div>
  );
}
