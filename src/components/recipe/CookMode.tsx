import { useEffect, useRef, type KeyboardEvent } from 'react';
import type { RecipeView } from '../../lib/recipe-view';
import type { Announce, TimerApi } from './hooks';
import { IngredientList, LiveRegions, StepContent, StepTimer } from './parts';

interface Props {
  recipe: RecipeView;
  open: boolean;
  index: number;
  setIndex: (i: number) => void;
  onClose: () => void;
  factor: number;
  servings: number;
  checked: Set<string>;
  onToggleIngredient: (key: string, on: boolean) => void;
  timers: TimerApi;
  wake: { supported: boolean; on: boolean; set: (on: boolean) => void };
  announce: Announce;
  live: { polite: string; assertive: string };
}

/**
 * Full-screen, one-step-at-a-time view. Native <dialog> + showModal() gives us the focus trap,
 * Esc to close, inert background, and focus return to the opener.
 */
export function CookMode(p: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const step = p.recipe.steps[p.index];
  const total = p.recipe.steps.length;
  const first = p.index === 0;
  const last = p.index === total - 1;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (p.open && !d.open) {
      d.showModal();
      d.querySelector<HTMLElement>('[data-step-heading]')?.focus();
    } else if (!p.open && d.open) d.close();
  }, [p.open]);

  // Always move focus to the new step's heading: it scrolls the step into view (otherwise, with
  // ingredients expanded on a small screen, nothing visibly changes) and keeps focus on screen.
  const go = (i: number) => {
    if (i < 0 || i >= total) return;
    p.setIndex(i);
    const s = p.recipe.steps[i];
    p.announce(`Step ${i + 1} of ${total}: ${s.title ?? ''}${s.optional ? ' (optional)' : ''}`);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('[data-step-heading]')?.focus());
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(p.index + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(p.index - 1);
    }
  };

  const navBtn =
    'inline-flex min-h-14 items-center gap-2 rounded-full px-6 text-lg font-bold aria-disabled:cursor-not-allowed aria-disabled:border-hairline aria-disabled:text-muted aria-disabled:bg-transparent';

  return (
    <dialog
      ref={ref}
      aria-labelledby="cook-title"
      onClose={p.onClose}
      onKeyDown={onKeyDown}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-bg p-0 text-ink backdrop:bg-ink/60"
    >
      <div className="mx-auto flex min-h-full max-w-4xl flex-col px-5 py-5 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink pb-4">
          <div>
            <p id="cook-title" className="font-display text-xl font-bold">
              {p.recipe.title} <span className="font-sans text-base font-normal text-muted">· Cook mode</span>
            </p>
            <p className="tnum text-sm font-semibold text-muted" aria-hidden="true">
              Step {p.index + 1} of {total}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {p.wake.supported && (
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  className="size-5 accent-[var(--accent)]"
                  checked={p.wake.on}
                  onChange={(e) => p.wake.set(e.target.checked)}
                />
                Keep screen on
              </label>
            )}
            <button
              type="button"
              onClick={() => ref.current?.close()}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-ink px-4 font-semibold"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
              Exit cook mode
            </button>
          </div>
        </header>

        {/* Progress: visual only; position is in the heading and announcements */}
        <div aria-hidden="true" className="mt-4 flex gap-1.5">
          {p.recipe.steps.map((s, i) => (
            <span key={s.id} className={`h-1.5 flex-1 rounded-full ${i <= p.index ? 'bg-accent' : 'bg-hairline'}`} />
          ))}
        </div>

        <div className="flex-1 py-8">
          <p className="eyebrow text-accent tnum" aria-hidden="true">
            Step {step.n} of {total}
          </p>
          <StepContent step={step} headingLevel={2} />
          {step.timer && (
            <div className="mt-6">
              <StepTimer step={step} api={p.timers} size="lg" />
            </div>
          )}

          <details className="group mt-10 rounded-card bg-surface p-5">
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-lg font-bold">
              <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" className="motion-ok:transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M9 6l6 6-6 6" />
              </svg>
              Ingredients <span className="font-normal text-muted">(for {p.servings} {p.recipe.yieldLabel})</span>
            </summary>
            <div className="mt-3">
              <IngredientList
                groups={p.recipe.ingredients}
                factor={p.factor}
                checked={p.checked}
                onToggle={p.onToggleIngredient}
                idPrefix="cook-ing-"
                headingLevel={3}
              />
            </div>
          </details>
        </div>

        <nav aria-label="Steps" className="sticky bottom-0 flex items-center justify-between gap-3 border-t-2 border-ink bg-bg py-4">
          <button
            type="button"
            aria-disabled={first}
            onClick={() => go(p.index - 1)}
            className={`${navBtn} border-2 border-ink`}
          >
            <span aria-hidden="true">←</span> Previous step
          </button>
          <p className="hidden text-sm text-muted sm:block">Tip: use the ← and → keys</p>
          {last ? (
            <button type="button" onClick={() => ref.current?.close()} className={`${navBtn} bg-accent text-accent-ink`}>
              Finish
            </button>
          ) : (
            <button type="button" onClick={() => go(p.index + 1)} className={`${navBtn} bg-accent text-accent-ink`}>
              Next step <span aria-hidden="true">→</span>
            </button>
          )}
        </nav>
      </div>
      <LiveRegions {...p.live} />
    </dialog>
  );
}
