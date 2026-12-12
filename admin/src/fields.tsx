import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

export type Errors = Record<string, string[]>;

const control =
  'w-full rounded-control border-2 border-border bg-raised px-3 py-2 text-ink aria-[invalid=true]:border-accent aria-[invalid=true]:bg-[color-mix(in_srgb,var(--accent)_6%,var(--raised))]';

interface Base {
  id: string;
  label: ReactNode;
  /** Visually hidden extra context appended to the label, e.g. " for ingredient 3" */
  srSuffix?: string;
  hint?: ReactNode;
  errors?: Errors;
  required?: boolean;
  className?: string;
  small?: boolean;
}

function describedBy(id: string, hint: unknown, err: string[] | undefined, extra?: string) {
  return [extra ?? '', hint ? `${id}-hint` : '', err?.length ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined;
}

function Label({ id, label, srSuffix, required, small }: Base) {
  return (
    <label htmlFor={id} className={`mb-1 block font-semibold ${small ? 'text-xs uppercase tracking-wider text-muted' : ''}`}>
      {label}
      {srSuffix && <span className="sr-only">{srSuffix}</span>}
      {required && <span className="font-normal text-muted"> (required)</span>}
    </label>
  );
}

function Below({ id, hint, errors }: Base) {
  const err = errors?.[id];
  return (
    <>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
      {err?.length ? (
        <p id={`${id}-err`} className="mt-1 flex gap-1.5 text-sm font-semibold text-accent">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" className="mt-0.5 shrink-0" fill="currentColor">
            <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
          </svg>
          <span>
            <span className="sr-only">Error: </span>
            {err.join(' ')}
          </span>
        </p>
      ) : null}
    </>
  );
}

export function TextField(props: Base & Omit<InputHTMLAttributes<HTMLInputElement>, 'id'>) {
  const { id, label, srSuffix, hint, errors, required, className, small, ...rest } = props;
  const err = errors?.[id];
  return (
    <div className={className}>
      <Label {...props} />
      <input
        id={id}
        className={`${control} ${small ? 'h-11' : 'h-12'}`}
        {...rest}
        aria-describedby={describedBy(id, hint, err, rest['aria-describedby'])}
        aria-invalid={err?.length ? true : undefined}
        aria-required={required || undefined}
      />
      <Below {...props} />
    </div>
  );
}

export function TextArea(props: Base & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'>) {
  const { id, label, srSuffix, hint, errors, required, className, small, ...rest } = props;
  const err = errors?.[id];
  return (
    <div className={className}>
      <Label {...props} />
      <textarea
        id={id}
        className={`${control} min-h-20 leading-relaxed`}
        {...rest}
        aria-describedby={describedBy(id, hint, err, rest['aria-describedby'])}
        aria-invalid={err?.length ? true : undefined}
        aria-required={required || undefined}
      />
      <Below {...props} />
    </div>
  );
}

export function SelectField(props: Base & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> & { children: ReactNode }) {
  const { id, label, srSuffix, hint, errors, required, className, small, children, ...rest } = props;
  const err = errors?.[id];
  return (
    <div className={className}>
      <Label {...props} />
      <select
        id={id}
        className={`${control} ${small ? 'h-11' : 'h-12'} font-semibold`}
        {...rest}
        aria-describedby={describedBy(id, hint, err, rest['aria-describedby'])}
        aria-invalid={err?.length ? true : undefined}
      >
        {children}
      </select>
      <Below {...props} />
    </div>
  );
}

export function Check({
  id,
  label,
  checked,
  onChange,
  className = '',
}: {
  id: string;
  label: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  className?: string;
}) {
  return (
    <label htmlFor={id} className={`inline-flex min-h-11 cursor-pointer items-center gap-2 font-semibold ${className}`}>
      <input id={id} type="checkbox" className="size-5 accent-[var(--accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function CheckGroup({
  legend,
  options,
  value,
  onChange,
  idPrefix,
}: {
  legend: string;
  options: Record<string, string>;
  value: string[];
  onChange: (v: string[]) => void;
  idPrefix: string;
}) {
  return (
    <fieldset>
      <legend className="mb-1 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-x-4">
        {Object.entries(options).map(([k, l]) => (
          <Check
            key={k}
            id={`${idPrefix}-${k}`}
            label={l}
            checked={value.includes(k)}
            onChange={(on) => onChange(on ? [...value, k] : value.filter((x) => x !== k))}
          />
        ))}
      </div>
    </fieldset>
  );
}

export const btn = {
  primary: 'inline-flex min-h-12 items-center gap-2 rounded-full bg-accent px-6 font-bold text-accent-ink disabled:opacity-60',
  secondary: 'inline-flex min-h-12 items-center gap-2 rounded-full border-2 border-ink px-5 font-bold text-ink',
  quiet: 'inline-flex min-h-11 items-center gap-2 rounded-full px-3 font-semibold text-accent underline',
  danger: 'inline-flex min-h-12 items-center gap-2 rounded-full border-2 border-accent px-5 font-bold text-accent',
};
