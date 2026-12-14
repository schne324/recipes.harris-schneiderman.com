/**
 * Editable form model ↔ recipe data. The form keeps everything as strings/booleans in flat rows;
 * toData() builds the schema shape and a map from schema paths (e.g. "steps[3].timer.duration")
 * to form field ids, so validation errors can link straight to the right input.
 */
import { formatIssues, isGroup, recipeFileSchema, type Ingredient, type RecipeData, type Step } from '../../src/content/schema';

let n = 0;
export const uid = (p: string) => `${p}${Date.now().toString(36)}${(n++).toString(36)}`;

export interface IngRow {
  id: string;
  kind: 'item' | 'group';
  /** group name when kind === 'group' */
  group: string;
  qty: string;
  unit: string;
  item: string;
  note: string;
  optional: boolean;
  noScale: boolean;
  recipe: string;
}

export interface StepRow {
  id: string;
  title: string;
  text: string;
  optional: boolean;
  timer: string;
  timerLabel: string;
  temp: string;
  where: string;
  cues: string;
}

export interface FormState {
  title: string;
  subtitle: string;
  description: string;
  servings: string;
  yieldLabel: string;
  prep: string;
  cook: string;
  total: string;
  heatMethod: string;
  heatTemp: string;
  course: string;
  rotation: string;
  cuisine: string;
  protein: string[];
  equipment: string[];
  keywords: string;
  imageSrc: string;
  imageAlt: string;
  imageDecorative: boolean;
  sourceName: string;
  sourceUrl: string;
  added: string;
  updated: string;
  ingredients: IngRow[];
  steps: StepRow[];
  notes: string;
}

export const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time

export const emptyIng = (): IngRow => ({
  id: uid('i'),
  kind: 'item',
  group: '',
  qty: '',
  unit: '',
  item: '',
  note: '',
  optional: false,
  noScale: false,
  recipe: '',
});
export const emptyGroup = (name = ''): IngRow => ({ ...emptyIng(), kind: 'group', group: name });
export const emptyStep = (): StepRow => ({
  id: uid('s'),
  title: '',
  text: '',
  optional: false,
  timer: '',
  timerLabel: '',
  temp: '',
  where: '',
  cues: '',
});

export function emptyForm(): FormState {
  return {
    title: '',
    subtitle: '',
    description: '',
    servings: '4',
    yieldLabel: '',
    prep: '',
    cook: '',
    total: '',
    heatMethod: '',
    heatTemp: '',
    course: 'main',
    rotation: '',
    cuisine: '',
    protein: [],
    equipment: [],
    keywords: '',
    imageSrc: '',
    imageAlt: '',
    imageDecorative: false,
    sourceName: '',
    sourceUrl: '',
    added: today(),
    updated: '',
    ingredients: [emptyIng()],
    steps: [emptyStep()],
    notes: '',
  };
}

export function ingFromData(i: Ingredient): IngRow {
  return {
    ...emptyIng(),
    qty: i.qty === undefined ? '' : String(i.qty),
    unit: i.unit ?? '',
    item: i.item,
    note: i.note ?? '',
    optional: !!i.optional,
    noScale: i.scale === false,
    recipe: i.recipe ?? '',
  };
}

export function stepFromData(s: Step): StepRow {
  return {
    ...emptyStep(),
    title: s.title ?? '',
    text: s.text,
    optional: !!s.optional,
    timer: s.timer?.duration ?? '',
    timerLabel: s.timer?.label ?? '',
    temp: s.doneness?.temp ?? '',
    where: s.doneness?.where ?? '',
    cues: (s.doneness?.cues ?? []).join('\n'),
  };
}

export function fromData(d: RecipeData, body: string): FormState {
  const rows: IngRow[] = [];
  for (const e of d.ingredients) {
    if (isGroup(e)) {
      rows.push(emptyGroup(e.group));
      rows.push(...e.items.map(ingFromData));
    } else rows.push(ingFromData(e));
  }
  return {
    title: d.title,
    subtitle: d.subtitle ?? '',
    description: d.description,
    servings: String(d.servings),
    yieldLabel: d.yieldLabel ?? '',
    prep: d.time.prep ?? '',
    cook: d.time.cook ?? '',
    total: d.time.total,
    heatMethod: d.heat?.method ?? '',
    heatTemp: d.heat?.temp ?? '',
    course: d.course,
    rotation: d.rotation ?? '',
    cuisine: d.cuisine ?? '',
    protein: d.protein ?? [],
    equipment: d.equipment ?? [],
    keywords: (d.keywords ?? []).join(', '),
    imageSrc: d.image?.src ?? '',
    imageAlt: d.image?.alt ?? '',
    imageDecorative: !!d.image?.decorative,
    sourceName: d.source?.name ?? '',
    sourceUrl: d.source?.url ?? '',
    added: d.added,
    updated: d.updated ?? '',
    ingredients: rows,
    steps: d.steps.map(stepFromData),
    notes: body,
  };
}

const t = (s: string) => s.trim() || undefined;
const qtyValue = (s: string): number | string | undefined => {
  const v = s.trim();
  if (!v) return undefined;
  return /^\d*\.?\d+$/.test(v) ? Number(v) : v;
};

export interface Built {
  data: RecipeData;
  /** schema path → form field id */
  fieldFor: (path: string) => string | undefined;
}

export function toData(f: FormState): Built {
  const map = new Map<string, string>([
    ['title', 'f-title'],
    ['subtitle', 'f-subtitle'],
    ['description', 'f-description'],
    ['servings', 'f-servings'],
    ['yieldLabel', 'f-yield'],
    ['time', 'f-total'],
    ['time.prep', 'f-prep'],
    ['time.cook', 'f-cook'],
    ['time.total', 'f-total'],
    ['heat', 'f-heat-method'],
    ['heat.method', 'f-heat-method'],
    ['heat.temp', 'f-heat-temp'],
    ['course', 'f-course'],
    ['rotation', 'f-rotation'],
    ['cuisine', 'f-cuisine'],
    ['image', 'f-image'],
    ['image.src', 'f-image'],
    ['image.alt', 'f-image-alt'],
    ['source.name', 'f-source-name'],
    ['source.url', 'f-source-url'],
    ['added', 'f-added'],
    ['ingredients', 'add-ingredient'],
    ['steps', 'add-step'],
  ]);

  // Ingredients: group rows start a group; rows before the first group are ungrouped.
  const ingredients: RecipeData['ingredients'] = [];
  let current: { group: string; items: Ingredient[] } | undefined;
  for (const row of f.ingredients) {
    if (row.kind === 'group') {
      current = { group: row.group.trim(), items: [] };
      map.set(`ingredients[${ingredients.length}]`, `${row.id}-group`);
      map.set(`ingredients[${ingredients.length}].group`, `${row.id}-group`);
      map.set(`ingredients[${ingredients.length}].items`, `${row.id}-group`);
      ingredients.push(current);
      continue;
    }
    if (!row.item.trim() && !row.qty.trim() && !row.unit.trim() && !row.note.trim()) continue; // blank row
    const ing: Ingredient = {
      qty: qtyValue(row.qty),
      unit: t(row.unit),
      item: row.item.trim(),
      note: t(row.note),
      optional: row.optional || undefined,
      recipe: t(row.recipe),
      scale: row.noScale ? false : undefined,
    } as Ingredient;
    const base = current ? `ingredients[${ingredients.length - 1}].items[${current.items.length}]` : `ingredients[${ingredients.length}]`;
    for (const k of ['qty', 'unit', 'item', 'note', 'recipe']) map.set(`${base}.${k}`, `${row.id}-${k}`);
    map.set(base, `${row.id}-item`);
    if (current) current.items.push(ing);
    else ingredients.push(ing);
  }

  const steps: Step[] = [];
  for (const row of f.steps) {
    if (!row.text.trim() && !row.title.trim()) continue;
    const i = steps.length;
    const cues = row.cues.split('\n').map((c) => c.trim()).filter(Boolean);
    steps.push({
      title: t(row.title),
      optional: row.optional || undefined,
      text: row.text.trim(),
      timer: t(row.timer) ? { duration: row.timer.trim(), label: t(row.timerLabel) } : undefined,
      doneness: t(row.temp) || cues.length ? { temp: t(row.temp), where: t(row.where), cues: cues.length ? cues : undefined } : undefined,
    } as Step);
    map.set(`steps[${i}]`, `${row.id}-text`);
    map.set(`steps[${i}].title`, `${row.id}-title`);
    map.set(`steps[${i}].text`, `${row.id}-text`);
    map.set(`steps[${i}].timer`, `${row.id}-timer`);
    map.set(`steps[${i}].timer.duration`, `${row.id}-timer`);
    map.set(`steps[${i}].doneness`, `${row.id}-temp`);
    map.set(`steps[${i}].doneness.temp`, `${row.id}-temp`);
  }

  const servings = Number(f.servings);
  const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
  const data = {
    title: f.title.trim(),
    subtitle: t(f.subtitle),
    description: f.description.trim(),
    servings: f.servings.trim() === '' || Number.isNaN(servings) ? (f.servings as unknown as number) : servings,
    yieldLabel: t(f.yieldLabel),
    time: { prep: t(f.prep), cook: t(f.cook), total: f.total.trim() },
    heat: t(f.heatMethod) || t(f.heatTemp) ? { method: f.heatMethod.trim(), temp: f.heatTemp.trim() } : undefined,
    course: f.course,
    rotation: t(f.rotation),
    cuisine: t(f.cuisine),
    protein: f.protein.length ? f.protein : undefined,
    equipment: f.equipment.length ? f.equipment : undefined,
    keywords: list(f.keywords).length ? list(f.keywords) : undefined,
    image: f.imageSrc ? { src: f.imageSrc, alt: f.imageDecorative ? '' : f.imageAlt, decorative: f.imageDecorative || undefined } : undefined,
    source: t(f.sourceName) ? { name: f.sourceName.trim(), url: t(f.sourceUrl) } : undefined,
    added: f.added,
    updated: t(f.updated),
    ingredients,
    steps,
  } as RecipeData;

  // Strip undefined keys so the zod .strict() objects and the YAML stay clean.
  const clean = JSON.parse(JSON.stringify(data)) as RecipeData;
  return {
    data: clean,
    fieldFor: (p) => {
      for (let cur = p; cur; cur = cur.replace(/(\.[^.[\]]+|\[\d+\])$/, '')) {
        const hit = map.get(cur);
        if (hit) return hit;
        if (!/(\.[^.[\]]+|\[\d+\])$/.test(cur)) break;
      }
      return undefined;
    },
  };
}

export interface FieldError {
  path: string;
  message: string;
  field?: string;
}

export function validate(f: FormState): { built: Built; errors: FieldError[] } {
  const built = toData(f);
  const r = recipeFileSchema.safeParse(built.data);
  const errors = r.success ? [] : formatIssues(r.error).map((e) => ({ ...e, field: built.fieldFor(e.path) }));
  return { built, errors };
}

export function slugify(title: string) {
  return title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Human label for a field id, for the error summary. */
export function describeRow(f: FormState, field?: string): string {
  if (!field) return '';
  const ingIdx = f.ingredients.findIndex((r) => field.startsWith(r.id));
  if (ingIdx >= 0) {
    const r = f.ingredients[ingIdx];
    return r.kind === 'group' ? `Ingredient group "${r.group || 'untitled'}"` : `Ingredient ${ingIdx + 1}${r.item ? ` (${r.item})` : ''}`;
  }
  const stepIdx = f.steps.findIndex((r) => field.startsWith(r.id));
  if (stepIdx >= 0) return `Step ${stepIdx + 1}`;
  return '';
}
