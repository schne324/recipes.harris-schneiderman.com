import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { COURSES, CUISINES, EQUIPMENT, PROTEINS, ROTATIONS } from '../../src/content/facets';
import { parseIngredients, parseSteps } from '../../src/lib/parse';
import { parseQuantity, pluralizeUnit } from '../../src/lib/quantity';
import { api, ApiError, type RecipeSummary } from './api';
import { DragonList } from './DragonList';
import { btn, Check, CheckGroup, SelectField, TextArea, TextField, type Errors } from './fields';
import {
  describeRow,
  emptyForm,
  emptyGroup,
  emptyIng,
  emptyStep,
  fromData,
  ingFromData,
  slugify,
  stepFromData,
  today,
  validate,
  type FieldError,
  type FormState,
  type IngRow,
  type StepRow,
} from './model';
import { Preview } from './Preview';

interface Props {
  slug?: string;
  recipes: RecipeSummary[];
  announce: (msg: string) => void;
  onSaved: (slug: string, message: string) => void;
  /** Message carried over from the previous screen (e.g. after creating a recipe) */
  flash?: string;
  consumeFlash?: () => void;
  onDeleted: () => void;
  setDirty: (dirty: boolean) => void;
}

export function RecipeForm({ slug, recipes, announce, onSaved, onDeleted, setDirty, flash, consumeFlash }: Props) {
  const isNew = !slug;
  const [form, setForm] = useState<FormState | null>(isNew ? emptyForm() : null);
  const [loadError, setLoadError] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<FieldError[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [imageVersion, setImageVersion] = useState(0);
  const savedSnapshot = useRef<string>('');
  const summaryRef = useRef<HTMLDivElement>(null);
  const deleteRef = useRef<HTMLDialogElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  const [alsoCommit, setAlsoCommit] = useState(true);
  const [summaryFocus, setSummaryFocus] = useState(0);
  const [pasteIng, setPasteIng] = useState('');
  const [pasteSteps, setPasteSteps] = useState('');

  // Load
  useEffect(() => {
    setShowErrors(false);
    setServerErrors([]);
    setStatus(flash ?? '');
    if (flash) consumeFlash?.();
    if (!slug) {
      const f = emptyForm();
      setForm(f);
      savedSnapshot.current = JSON.stringify(f);
      return;
    }
    setForm(null);
    api
      .get(slug)
      .then(({ data, body }) => {
        const f = fromData(data, body);
        setForm(f);
        savedSnapshot.current = JSON.stringify(f);
      })
      .catch((e) => setLoadError((e as Error).message));
  }, [slug]);

  const v = useMemo(() => (form ? validate(form) : null), [form]);
  // Focus the error summary after it renders (GOV.UK pattern: summary first, links to fields).
  useEffect(() => {
    if (summaryFocus) summaryRef.current?.focus();
  }, [summaryFocus]);
  const dirty = !!form && JSON.stringify(form) !== savedSnapshot.current;
  useEffect(() => {
    setDirty(dirty);
  }, [dirty, setDirty]);

  if (loadError) return <p role="alert">Couldn't load this recipe: {loadError}</p>;
  if (!form || !v) return <p role="status">Loading…</p>;

  const set = <K extends keyof FormState>(k: K, val: FormState[K]) => setForm((f) => (f ? { ...f, [k]: val } : f));
  const targetSlug = slug ?? slugify(form.title);

  const allErrors: FieldError[] = showErrors ? [...v.errors, ...serverErrors] : [];
  const errors: Errors = {};
  for (const e of allErrors) {
    const k = e.field ?? 'f-title';
    (errors[k] ??= []).push(e.message);
  }

  const focusSummary = () => setSummaryFocus((n) => n + 1);

  // ---------- Ingredients ----------
  const setIng = (id: string, patch: Partial<IngRow>) =>
    setForm((f) => (f ? { ...f, ingredients: f.ingredients.map((r) => (r.id === id ? { ...r, ...patch } : r)) } : f));
  const removeIng = (id: string) => {
    const idx = form.ingredients.findIndex((r) => r.id === id);
    const row = form.ingredients[idx];
    const next = form.ingredients.filter((r) => r.id !== id);
    set('ingredients', next);
    announce(`Removed ${row.kind === 'group' ? `group ${row.group || 'untitled'}` : row.item || 'empty ingredient'}.`);
    const focusRow = next[idx] ?? next[idx - 1];
    requestAnimationFrame(() =>
      document.getElementById(focusRow ? `${focusRow.id}-${focusRow.kind === 'group' ? 'group' : 'qty'}` : 'add-ingredient')?.focus(),
    );
  };
  const addIng = (row: IngRow) => {
    set('ingredients', [...form.ingredients, row]);
    requestAnimationFrame(() => document.getElementById(`${row.id}-${row.kind === 'group' ? 'group' : 'qty'}`)?.focus());
  };
  const ingLabel = (r: IngRow, i: number) =>
    r.kind === 'group'
      ? `group ${r.group || 'untitled'}`
      : [r.qty, r.unit && pluralizeUnit(r.unit, parseQuantity(r.qty)?.max ?? parseQuantity(r.qty)?.min ?? 1), r.item].filter(Boolean).join(' ') ||
        `ingredient ${i + 1}`;

  // ---------- Steps ----------
  const setStep = (id: string, patch: Partial<StepRow>) =>
    setForm((f) => (f ? { ...f, steps: f.steps.map((r) => (r.id === id ? { ...r, ...patch } : r)) } : f));
  const removeStep = (id: string) => {
    const idx = form.steps.findIndex((r) => r.id === id);
    const next = form.steps.filter((r) => r.id !== id);
    set('steps', next);
    announce(`Removed step ${idx + 1}.`);
    const focusRow = next[idx] ?? next[idx - 1];
    requestAnimationFrame(() => document.getElementById(focusRow ? `${focusRow.id}-title` : 'add-step')?.focus());
  };
  const stepLabel = (r: StepRow, i: number) => `step ${i + 1}${r.title ? `, ${r.title.replace(/[.:]$/, '')}` : ''}`;

  // ---------- Paste to parse ----------
  const parseIngPaste = () => {
    const entries = parseIngredients(pasteIng);
    const rows: IngRow[] = entries.flatMap((e) => ('group' in e ? [emptyGroup(e.group), ...e.items.map(ingFromData)] : [ingFromData(e)]));
    if (!rows.length) return announce('Nothing to parse. Paste one ingredient per line.');
    const keep = form.ingredients.filter((r) => r.kind === 'group' || r.item.trim() || r.qty.trim());
    set('ingredients', [...keep, ...rows]);
    setPasteIng('');
    announce(`Added ${rows.filter((r) => r.kind === 'item').length} ingredients. Review them below.`);
    requestAnimationFrame(() => document.getElementById(`${rows[0].id}-${rows[0].kind === 'group' ? 'group' : 'qty'}`)?.focus());
  };
  const parseStepPaste = () => {
    const rows = parseSteps(pasteSteps).map(stepFromData);
    if (!rows.length) return announce('Nothing to parse. Paste the method with one step per line or paragraph.');
    const keep = form.steps.filter((r) => r.text.trim() || r.title.trim());
    set('steps', [...keep, ...rows]);
    setPasteSteps('');
    announce(`Added ${rows.length} steps. Review them below.`);
    requestAnimationFrame(() => document.getElementById(`${rows[0].id}-title`)?.focus());
  };

  // ---------- Photo ----------
  const upload = async (file: File) => {
    if (!targetSlug) {
      setStatus('Add a title before adding a photo (the title sets the folder name).');
      return;
    }
    setBusy(true);
    try {
      const { src } = await api.uploadImage(targetSlug, file);
      set('imageSrc', src);
      setImageVersion((n) => n + 1);
      setStatus('Photo added. Describe it in the alt text field.');
      requestAnimationFrame(() => document.getElementById('f-image-alt')?.focus());
    } catch (e) {
      setStatus(`Photo upload failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  // ---------- Save ----------
  const save = async (commit: boolean) => {
    setShowErrors(true);
    setServerErrors([]);
    const current = validate(isNew ? form : { ...form, updated: today() });
    if (current.errors.length) {
      setStatus('');
      return focusSummary();
    }
    if (!targetSlug) {
      setServerErrors([{ path: 'title', message: 'The title needs at least one letter or number (it becomes the URL).', field: 'f-title' }]);
      return focusSummary();
    }
    setBusy(true);
    setStatus('Saving…');
    try {
      if (isNew) await api.create(targetSlug, current.built.data, form.notes);
      else await api.update(targetSlug, current.built.data, form.notes);
      let msg = `Saved ${form.title}.`;
      if (commit) {
        const { hash } = await api.commit(`recipe: ${isNew ? 'add' : 'update'} ${form.title}`, [`src/content/recipes/${targetSlug}`]);
        msg = `Saved and committed ${form.title} (${hash}).`;
      }
      const nextForm = isNew ? form : { ...form, updated: today() };
      savedSnapshot.current = JSON.stringify(nextForm);
      setForm(nextForm);
      setShowErrors(false);
      setStatus(msg);
      onSaved(targetSlug, msg);
    } catch (e) {
      if (e instanceof ApiError && e.body?.problems) {
        setServerErrors(
          (e.body.problems as { path: string; message: string }[]).map((p) => ({ ...p, field: current.built.fieldFor(p.path) })),
        );
        setStatus('');
        focusSummary();
      } else setStatus(`Couldn't save: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void save(false);
  };

  const doDelete = async () => {
    if (!slug) return;
    setBusy(true);
    try {
      await api.remove(slug);
      if (alsoCommit) await api.commit(`recipe: delete ${form.title}`, [`src/content/recipes/${slug}`]);
      deleteRef.current?.close();
      savedSnapshot.current = JSON.stringify(form);
      setDirty(false);
      announce(`Deleted ${form.title}${alsoCommit ? ' and committed' : ''}.`);
      onDeleted();
    } catch (e) {
      deleteRef.current?.close();
      setStatus(`Couldn't delete: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const recipeOptions = recipes.filter((r) => r.slug !== slug);
  const sectionCls = 'rounded-card bg-surface p-5 sm:p-6 space-y-5';
  const h2 = 'font-display text-2xl font-extrabold';

  return (
    <div className="grid gap-8 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form onSubmit={onSubmit} noValidate aria-labelledby="editor-heading" className="min-w-0 space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 id="editor-heading" tabIndex={-1} className="font-display text-[2.5rem] leading-none font-black">
            {isNew ? 'New recipe' : form.title || slug}
          </h1>
          {!isNew && (
            <a href={`http://localhost:4321/recipes/${slug}/`} className="font-semibold" target="_blank" rel="noreferrer">
              View on local site<span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </div>
        <p className="text-sm text-muted">
          File: <code>src/content/recipes/{targetSlug || '…'}/index.md</code>
          {isNew && ' · the folder name comes from the title and is fixed once saved.'}
        </p>

        {allErrors.length > 0 && (
          <div ref={summaryRef} tabIndex={-1} aria-labelledby="error-summary-heading" className="rounded-card border-4 border-accent bg-raised p-5">
            <h2 id="error-summary-heading" className="text-xl font-extrabold">
              {allErrors.length === 1 ? '1 problem' : `${allErrors.length} problems`} to fix before saving
            </h2>
            <ul className="mt-3 list-disc space-y-1 pl-6">
              {allErrors.map((e, i) => (
                <li key={i}>
                  <a
                    href={`#${e.field ?? 'f-title'}`}
                    onClick={(ev) => {
                      ev.preventDefault();
                      const el = document.getElementById(e.field ?? 'f-title');
                      el?.closest('details')?.setAttribute('open', '');
                      el?.focus();
                      el?.scrollIntoView({ block: 'center' });
                    }}
                  >
                    {describeRow(form, e.field) ? `${describeRow(form, e.field)}: ` : ''}
                    {e.message}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* ---------- Basics ---------- */}
        <section className={sectionCls}>
          <h2 id="sec-basics" className={h2}>
            Basics
          </h2>
          <TextField id="f-title" label="Title" required value={form.title} onChange={(e) => set('title', e.target.value)} errors={errors} autoComplete="off" />
          <TextField id="f-subtitle" label="Subtitle" value={form.subtitle} onChange={(e) => set('subtitle', e.target.value)} errors={errors} hint="Optional, e.g. “in the Breville Smart Oven Air Fryer Pro”." />
          <TextArea
            id="f-description"
            label="Description"
            required
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            errors={errors}
            hint={`One or two sentences for cards and search results. ${form.description.length}/200 characters.`}
            rows={2}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="f-servings" label="Servings" required type="number" inputMode="numeric" min={1} value={form.servings} onChange={(e) => set('servings', e.target.value)} errors={errors} />
            <TextField id="f-yield" label="Yield unit" value={form.yieldLabel} onChange={(e) => set('yieldLabel', e.target.value)} errors={errors} hint="Leave blank for “servings”; or cups, jars…" />
          </div>
        </section>

        {/* ---------- Time & heat ---------- */}
        <section className={sectionCls}>
          <h2 id="sec-time" className={h2}>
            Time and heat
          </h2>
          <p id="duration-hint" className="text-sm text-muted">
            Durations look like <code>30m</code>, <code>2h</code>, <code>2h30m</code>; ranges like <code>4h-5h</code>.
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField id="f-total" label="Total time" required value={form.total} onChange={(e) => set('total', e.target.value)} errors={errors} aria-describedby="duration-hint" />
            <TextField id="f-prep" label="Prep time" value={form.prep} onChange={(e) => set('prep', e.target.value)} errors={errors} />
            <TextField id="f-cook" label="Cook time" value={form.cook} onChange={(e) => set('cook', e.target.value)} errors={errors} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="f-heat-method" label="Heat method" value={form.heatMethod} onChange={(e) => set('heatMethod', e.target.value)} errors={errors} hint="e.g. Bake, Air fry, High pressure" />
            <TextField id="f-heat-temp" label="Heat temperature" value={form.heatTemp} onChange={(e) => set('heatTemp', e.target.value)} errors={errors} hint="e.g. 275F or 135C" />
          </div>
        </section>

        {/* ---------- Categories ---------- */}
        <section className={sectionCls}>
          <h2 id="sec-cats" className={h2}>
            Categories
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField id="f-course" label="Course" required value={form.course} onChange={(e) => set('course', e.target.value)} errors={errors}>
              {Object.entries(COURSES).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </SelectField>
            <SelectField id="f-cuisine" label="Cuisine" value={form.cuisine} onChange={(e) => set('cuisine', e.target.value)} errors={errors}>
              <option value="">None</option>
              {Object.entries(CUISINES).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </SelectField>
            <SelectField id="f-rotation" label="Dinner planner rotation" value={form.rotation} onChange={(e) => set('rotation', e.target.value)} errors={errors}>
              <option value="">Default (everyday for mains)</option>
              {Object.entries(ROTATIONS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </SelectField>
          </div>
          <CheckGroup legend="Protein" idPrefix="f-protein" options={PROTEINS} value={form.protein} onChange={(v) => set('protein', v)} />
          <CheckGroup legend="Equipment" idPrefix="f-equipment" options={EQUIPMENT} value={form.equipment} onChange={(v) => set('equipment', v)} />
          <TextField id="f-keywords" label="Search keywords" value={form.keywords} onChange={(e) => set('keywords', e.target.value)} errors={errors} hint="Comma-separated, e.g. ribs, low-and-slow" />
        </section>

        {/* ---------- Photo ---------- */}
        <section className={sectionCls}>
          <h2 id="sec-photo" className={h2}>
            Photo
          </h2>
          {form.imageSrc && targetSlug && (
            <img src={`/__admin/image/${targetSlug}?v=${imageVersion}`} alt="" className="max-h-56 rounded-control object-cover" />
          )}
          <div>
            <label htmlFor="f-image" className="mb-1 block font-semibold">
              {form.imageSrc ? 'Replace photo' : 'Add a photo'}
            </label>
            <input
              id="f-image"
              type="file"
              accept="image/*"
              aria-describedby="f-image-hint"
              onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])}
              className="block w-full rounded-control border-2 border-dashed border-border bg-raised p-3 file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:font-bold file:text-bg"
            />
            <p id="f-image-hint" className="mt-1 text-sm text-muted">
              Optional. Saved as hero.jpg next to the recipe (resized to 2400px max) and optimized at build time.
            </p>
          </div>
          {form.imageSrc && (
            <>
              <TextArea
                id="f-image-alt"
                label="Alt text"
                required={!form.imageDecorative}
                disabled={form.imageDecorative}
                value={form.imageAlt}
                onChange={(e) => set('imageAlt', e.target.value)}
                errors={errors}
                rows={2}
                hint="Describe what the photo shows, as you would to someone on the phone."
              />
              <div className="flex flex-wrap items-center gap-4">
                <Check id="f-image-decorative" label="Photo is decorative (no alt text)" checked={form.imageDecorative} onChange={(v) => set('imageDecorative', v)} />
                <button type="button" className={btn.quiet} onClick={() => set('imageSrc', '')}>
                  Remove photo
                </button>
              </div>
            </>
          )}
        </section>

        {/* ---------- Ingredients ---------- */}
        <section className={sectionCls}>
          <h2 id="sec-ing" className={h2}>
            Ingredients
          </h2>
          <details className="rounded-control border-2 border-border bg-raised p-4" open={form.ingredients.every((r) => !r.item)}>
            <summary className="cursor-pointer font-bold">Paste a list to parse</summary>
            <TextArea
              id="paste-ingredients"
              className="mt-3"
              label="Ingredient list"
              hint="One per line. “Sauce:” lines start a group; “(optional)” marks optional items. Parsed rows are added below for you to check."
              value={pasteIng}
              onChange={(e) => setPasteIng(e.target.value)}
              rows={6}
            />
            <button type="button" className={`${btn.secondary} mt-3`} onClick={parseIngPaste}>
              Parse and add ingredients
            </button>
          </details>

          <DragonList
            items={form.ingredients}
            onChange={(rows) => set('ingredients', rows)}
            itemLabel={ingLabel}
            noun="ingredients"
            announce={announce}
            className="space-y-3"
            renderItem={(r, i, controls) =>
              r.kind === 'group' ? (
                <div className="flex flex-wrap items-end gap-3 rounded-control border-l-4 border-ink bg-bg p-3">
                  <TextField
                    id={`${r.id}-group`}
                    className="min-w-48 flex-1"
                    label="Group name"
                    small
                    value={r.group}
                    onChange={(e) => setIng(r.id, { group: e.target.value })}
                    errors={errors}
                    hint="Ingredients below this belong to the group."
                  />
                  {controls}
                  <button type="button" className={btn.quiet} onClick={() => removeIng(r.id)}>
                    Remove<span className="sr-only"> {ingLabel(r, i)}</span>
                  </button>
                </div>
              ) : (
                <div className="rounded-control bg-bg p-3">
                  <div className="flex flex-wrap items-end gap-3">
                    <TextField id={`${r.id}-qty`} className="w-24" small label="Qty" srSuffix={`, ingredient ${i + 1}`} value={r.qty} onChange={(e) => setIng(r.id, { qty: e.target.value })} errors={errors} />
                    <TextField id={`${r.id}-unit`} className="w-28" small label="Unit" srSuffix={`, ingredient ${i + 1}`} value={r.unit} onChange={(e) => setIng(r.id, { unit: e.target.value })} errors={errors} />
                    <TextField id={`${r.id}-item`} className="min-w-44 flex-[2]" small label="Item" srSuffix={`, ingredient ${i + 1}`} value={r.item} onChange={(e) => setIng(r.id, { item: e.target.value })} errors={errors} />
                    <TextField id={`${r.id}-note`} className="min-w-36 flex-1" small label="Note" srSuffix={`, ingredient ${i + 1}`} value={r.note} onChange={(e) => setIng(r.id, { note: e.target.value })} errors={errors} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <Check id={`${r.id}-optional`} label={<>Optional<span className="sr-only">, ingredient {i + 1}</span></>} checked={r.optional} onChange={(val) => setIng(r.id, { optional: val })} />
                    <Check id={`${r.id}-noscale`} label={<>Don't scale<span className="sr-only">, ingredient {i + 1}</span></>} checked={r.noScale} onChange={(val) => setIng(r.id, { noScale: val })} />
                    <SelectField id={`${r.id}-recipe`} small className="min-w-44" label="Links to recipe" srSuffix={`, ingredient ${i + 1}`} value={r.recipe} onChange={(e) => setIng(r.id, { recipe: e.target.value })} errors={errors}>
                      <option value="">No link</option>
                      {recipeOptions.map((o) => (
                        <option key={o.slug} value={o.slug}>
                          {o.title}
                        </option>
                      ))}
                    </SelectField>
                    <div className="ml-auto flex items-center gap-1.5">
                      {controls}
                      <button type="button" className={btn.quiet} onClick={() => removeIng(r.id)}>
                        Remove<span className="sr-only"> {ingLabel(r, i)}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )
            }
          />
          <div className="flex flex-wrap gap-3">
            <button id="add-ingredient" type="button" className={btn.secondary} onClick={() => addIng(emptyIng())}>
              + Ingredient
            </button>
            <button type="button" className={btn.secondary} onClick={() => addIng(emptyGroup())}>
              + Group heading
            </button>
          </div>
        </section>

        {/* ---------- Steps ---------- */}
        <section className={sectionCls}>
          <h2 id="sec-steps" className={h2}>
            Steps
          </h2>
          <details className="rounded-control border-2 border-border bg-raised p-4" open={form.steps.every((r) => !r.text)}>
            <summary className="cursor-pointer font-bold">Paste a method to parse</summary>
            <TextArea
              id="paste-steps"
              className="mt-3"
              label="Method"
              hint="One step per line or paragraph. “Title: text” and “**Title.** text” become step titles; “(Timer: 30 min)” becomes a timer."
              value={pasteSteps}
              onChange={(e) => setPasteSteps(e.target.value)}
              rows={6}
            />
            <button type="button" className={`${btn.secondary} mt-3`} onClick={parseStepPaste}>
              Parse and add steps
            </button>
          </details>

          <DragonList
            items={form.steps}
            onChange={(rows) => set('steps', rows)}
            itemLabel={stepLabel}
            noun="steps"
            announce={announce}
            className="space-y-4"
            renderItem={(r, i, controls) => (
              <div className="rounded-control bg-bg p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-display text-xl font-extrabold" aria-hidden="true">
                    Step {i + 1}
                  </p>
                  <div className="flex items-center gap-1.5">
                    {controls}
                    <button type="button" className={btn.quiet} onClick={() => removeStep(r.id)}>
                      Remove<span className="sr-only"> {stepLabel(r, i)}</span>
                    </button>
                  </div>
                </div>
                <div className="mt-2 grid gap-3">
                  <div className="flex flex-wrap items-end gap-3">
                    <TextField id={`${r.id}-title`} className="min-w-48 flex-1" small label="Title" srSuffix={`, step ${i + 1}`} value={r.title} onChange={(e) => setStep(r.id, { title: e.target.value })} errors={errors} />
                    <TextField id={`${r.id}-timer`} className="w-36" small label="Timer" srSuffix={`, step ${i + 1}`} value={r.timer} onChange={(e) => setStep(r.id, { timer: e.target.value })} errors={errors} aria-describedby="duration-hint" />
                    <Check id={`${r.id}-optional`} label={<>Optional<span className="sr-only">, step {i + 1}</span></>} checked={r.optional} onChange={(val) => setStep(r.id, { optional: val })} />
                  </div>
                  <TextArea id={`${r.id}-text`} small label="Text" srSuffix={`, step ${i + 1}`} required value={r.text} onChange={(e) => setStep(r.id, { text: e.target.value })} errors={errors} rows={3} hint={i === 0 ? '**bold**, *italic* and [links](https://…) work here.' : undefined} />
                  <details open={!!(r.temp || r.cues)} className="rounded-control border-2 border-border p-3">
                    <summary className="cursor-pointer font-semibold">
                      Doneness<span className="sr-only">, step {i + 1}</span>
                      {r.temp && <span className="font-normal text-muted"> · {r.temp}</span>}
                    </summary>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <TextField id={`${r.id}-temp`} small label="Target temperature" srSuffix={`, step ${i + 1}`} value={r.temp} onChange={(e) => setStep(r.id, { temp: e.target.value })} errors={errors} hint="e.g. 195F-203F" />
                      <TextField id={`${r.id}-where`} small label="Where to measure" srSuffix={`, step ${i + 1}`} value={r.where} onChange={(e) => setStep(r.id, { where: e.target.value })} errors={errors} hint="e.g. internal, thickest part" />
                      <TextArea id={`${r.id}-cues`} small className="sm:col-span-2" label="Sensory cues" srSuffix={`, step ${i + 1}`} value={r.cues} onChange={(e) => setStep(r.id, { cues: e.target.value })} errors={errors} rows={2} hint="One per line." />
                    </div>
                  </details>
                </div>
              </div>
            )}
          />
          <button
            id="add-step"
            type="button"
            className={btn.secondary}
            onClick={() => {
              const row = emptyStep();
              set('steps', [...form.steps, row]);
              requestAnimationFrame(() => document.getElementById(`${row.id}-title`)?.focus());
            }}
          >
            + Step
          </button>
        </section>

        {/* ---------- Notes & source ---------- */}
        <section className={sectionCls}>
          <h2 id="sec-notes" className={h2}>
            Notes and source
          </h2>
          <TextArea id="f-notes" label="Notes" value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={5} hint="Markdown. Shown after the steps." />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="f-source-name" label="Adapted from" value={form.sourceName} onChange={(e) => set('sourceName', e.target.value)} errors={errors} />
            <TextField id="f-source-url" label="Source URL" type="url" value={form.sourceUrl} onChange={(e) => set('sourceUrl', e.target.value)} errors={errors} />
          </div>
          <TextField id="f-added" label="Date added" type="date" className="max-w-xs" value={form.added} onChange={(e) => set('added', e.target.value)} errors={errors} />
        </section>

        {/* ---------- Actions ---------- */}
        <div className="sticky bottom-0 z-10 -mx-2 flex flex-wrap items-center gap-3 border-t-2 border-ink bg-bg px-2 py-4">
          <button type="submit" className={btn.secondary} aria-disabled={busy}>
            Save
          </button>
          <button type="button" className={btn.primary} aria-disabled={busy} onClick={() => !busy && void save(true)}>
            Save and commit
          </button>
          {!isNew && (
            <button type="button" className={`${btn.danger} ml-auto`} onClick={() => {
                deleteRef.current?.showModal();
                cancelDeleteRef.current?.focus(); // safest default
              }}>
              Delete…
            </button>
          )}
          <p role="status" className="basis-full text-sm font-semibold">
            {status}
            {dirty && !status && <span className="text-muted">Unsaved changes</span>}
          </p>
        </div>
      </form>

      <Preview slug={targetSlug} data={v.errors.length ? undefined : v.built.data} notes={form.notes} errorCount={v.errors.length} imageVersion={imageVersion} />

      <dialog ref={deleteRef} aria-labelledby="del-title" aria-describedby="del-desc" className="m-auto max-w-lg rounded-card bg-raised p-6 text-ink backdrop:bg-ink/60">
        <h2 id="del-title" className="font-display text-2xl font-extrabold">
          Delete {form.title}?
        </h2>
        <p id="del-desc" className="mt-3">
          This removes <code>src/content/recipes/{slug}/</code>. You can get it back from git history.
        </p>
        <Check id="del-commit" className="mt-3" label="Also commit the deletion" checked={alsoCommit} onChange={setAlsoCommit} />
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" className={btn.danger} onClick={() => void doDelete()} aria-disabled={busy}>
            Delete recipe
          </button>
          <button ref={cancelDeleteRef} type="button" className={btn.secondary} onClick={() => deleteRef.current?.close()}>
            Cancel
          </button>
        </div>
      </dialog>
    </div>
  );
}
