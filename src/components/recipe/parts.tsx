import type { ReactNode } from 'react';
import { formatQuantity, pluralizeUnit } from '../../lib/quantity';
import type { IngredientView, StepView, TextValue } from '../../lib/recipe-view';
import { formatClock } from '../../lib/time';
import { InlineMarkdown } from '../../lib/inline-md';
import type { TimerApi } from './hooks';

/** Visual text for sighted users, spoken text for screen readers (e.g. "4–5 hr" / "4 to 5 hours"). */
export function Spoken({ v }: { v: TextValue }) {
  if (v.text === v.spoken) return <>{v.text}</>;
  return (
    <>
      <span aria-hidden="true">{v.text}</span>
      <span className="sr-only">{v.spoken}</span>
    </>
  );
}

/** Ranges like "3–5": keep the visible text in the accessible name (WCAG 2.5.3), but say "to". */
function RangeText({ text }: { text: string }) {
  const parts = text.split('–');
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts[0]}
      <span aria-hidden="true">–</span>
      <span className="sr-only"> to </span>
      {parts[1]}
    </>
  );
}

export function OptionalBadge() {
  return (
    <>
      <span className="sr-only">, </span>
      <span className="ml-1.5 inline-block rounded-full border border-accent px-2 py-px align-[0.1em] text-[0.6875rem] leading-normal font-bold tracking-[0.08em] text-accent uppercase">
        Optional
      </span>
    </>
  );
}

export function IngredientLine({ ing, factor }: { ing: IngredientView; factor: number }) {
  let qty: ReactNode = null;
  let unit = ing.unit;
  if (ing.qty) {
    const q = ing.scale ? { min: ing.qty.min * factor, max: ing.qty.max && ing.qty.max * factor } : ing.qty;
    const f = formatQuantity(q);
    qty = (
      <span className="tnum font-semibold">
        <RangeText text={f.text} />
      </span>
    );
    if (unit) unit = pluralizeUnit(unit, f.value);
  }
  return (
    <>
      {qty}
      {qty && ' '}
      {unit && <span className="font-semibold">{unit} </span>}
      <span>{ing.item}</span>
      {ing.note && <span className="text-muted">, {ing.note}</span>}
      {ing.optional && <OptionalBadge />}
    </>
  );
}

interface IngredientListProps {
  groups: { name?: string; items: IngredientView[] }[];
  factor: number;
  checked: Set<string>;
  onToggle: (key: string, on: boolean) => void;
  idPrefix: string;
  headingLevel: 3 | 4;
}

export function IngredientList({ groups, factor, checked, onToggle, idPrefix, headingLevel }: IngredientListProps) {
  const H = `h${headingLevel}` as 'h3' | 'h4';
  return (
    <div className="space-y-6">
      {groups.map((g, gi) => (
        <div key={gi}>
          {g.name && <H className="mb-2 text-lg font-bold">{g.name}</H>}
          <ul role="list" className="divide-y divide-hairline">
            {g.items.map((ing) => {
              const id = `${idPrefix}${ing.key}`;
              const isChecked = checked.has(ing.key);
              return (
                <li key={ing.key} className="flex items-start gap-3 py-2.5">
                  <input
                    type="checkbox"
                    id={id}
                    checked={isChecked}
                    onChange={(e) => onToggle(ing.key, e.target.checked)}
                    className="mt-[0.2rem] size-5 shrink-0 cursor-pointer accent-[var(--accent)]"
                  />
                  <div className="min-w-0">
                    <label
                      htmlFor={id}
                      className={`cursor-pointer ${isChecked ? 'text-muted line-through decoration-2' : ''}`}
                    >
                      <IngredientLine ing={ing} factor={factor} />
                    </label>
                    {ing.recipe && (
                      <a href={`/recipes/${ing.recipe.slug}/`} className="block text-sm font-semibold">
                        Recipe: {ing.recipe.title ?? ing.item}
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function DonenessCallout({ d }: { d: NonNullable<StepView['doneness']> }) {
  return (
    <div className="mt-4 rounded-control border-2 border-ink bg-raised p-4">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" className="self-center text-accent" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round">
          <path d="M14 14.8V4a2 2 0 10-4 0v10.8a4 4 0 104 0zM12 17v-5" />
        </svg>
        <span className="eyebrow text-accent">Done at</span>
        {d.temp && (
          <span className="text-lg font-bold">
            <Spoken v={d.temp} />
          </span>
        )}
        {d.where && <span className="text-muted">{d.where}</span>}
      </p>
      {d.cues.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-9 marker:text-accent">
          {d.cues.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function StepTimer({ step, api, size = 'md' }: { step: StepView; api: TimerApi; size?: 'md' | 'lg' }) {
  const t = api.timers[step.id];
  if (!t || !step.timer) return null;
  const left = api.remaining(t);
  const labelId = `${size}-timer-${step.id}`;
  const done = t.status === 'done';
  const btn =
    'inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 font-semibold focus-visible:outline-offset-2';
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className={`inline-flex flex-wrap items-center gap-2 rounded-full border-2 p-1 pl-4 ${
        done ? 'border-accent bg-accent text-accent-ink' : 'border-ink bg-raised'
      } ${size === 'lg' ? 'text-xl' : ''}`}
    >
      <span id={labelId} className="sr-only">
        {t.label} timer
      </span>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round">
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2.5M9 2h6" />
      </svg>
      <span role="timer" className={`tnum font-bold ${done ? 'motion-ok:animate-pulse' : ''}`}>
        {done ? 'Done!' : formatClock(left)}
      </span>
      {t.status === 'running' ? (
        <button type="button" className={`${btn} bg-ink text-bg`} onClick={() => api.pause(step.id)}>
          Pause<span className="sr-only"> {t.label} timer</span>
        </button>
      ) : (
        <button
          type="button"
          className={`${btn} ${done ? 'bg-accent-ink text-accent' : 'bg-accent text-accent-ink'}`}
          onClick={() => api.start(step.id)}
        >
          {t.status === 'paused' ? 'Resume' : done ? 'Restart' : 'Start'}
          <span className="sr-only">
            {' '}
            {t.label} timer{t.status === 'idle' ? `, ${formatClock(t.duration)}` : ''}
          </span>
        </button>
      )}
      {t.status !== 'idle' && (
        <button
          type="button"
          className={`${btn} border-2 ${done ? 'border-accent-ink' : 'border-ink'}`}
          onClick={() => api.reset(step.id)}
        >
          Reset<span className="sr-only"> {t.label} timer</span>
        </button>
      )}
    </div>
  );
}

export function StepContent({ step, headingLevel }: { step: StepView; headingLevel?: 2 }) {
  const title = step.title ? (
    <>
      <strong className="font-bold">{step.title}</strong>
      {step.optional && <OptionalBadge />}
    </>
  ) : step.optional ? (
    <OptionalBadge />
  ) : null;
  return (
    <>
      {headingLevel ? (
        // Focused when cook mode opens or the step changes. A 4px accent underline marks focus; the
        // padding swaps for the border so nothing shifts (no transparent border: forced colors would show it).
        <h2
          className="display w-fit pb-1 text-[clamp(2rem,5vw,3.25rem)] focus:border-b-4 focus:border-accent focus:pb-0"
          tabIndex={-1}
          data-step-heading
        >
          <span className="sr-only">Step {step.n}: </span>
          {step.title ?? `Step ${step.n}`}
          {step.optional && <OptionalBadge />}
        </h2>
      ) : (
        title && <p className="text-lg">{title}</p>
      )}
      <p className={headingLevel ? 'mt-4 text-[clamp(1.25rem,2.5vw,1.6rem)] leading-snug' : 'mt-1'}>
        <InlineMarkdown text={step.text} />
      </p>
      {step.doneness && <DonenessCallout d={step.doneness} />}
    </>
  );
}

export function LiveRegions({ polite, assertive }: { polite: string; assertive: string }) {
  return (
    <>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {polite}
      </div>
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {assertive}
      </div>
    </>
  );
}
