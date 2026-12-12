/**
 * Turns validated recipe data into a render-ready, JSON-serializable view model.
 * Used by Astro pages (passed as island props) and by the admin's live preview.
 */
import { COURSES, CUISINES, EQUIPMENT, PROTEINS } from '../content/facets';
import type { Ingredient, IngredientEntry, Step } from '../content/schema';
import { formatQuantity, parseQuantity, type ParsedQuantity } from './quantity';
import {
  formatDurationRange,
  formatTemperatureRange,
  parseDuration,
  parseDurationRange,
  parseTemperatureRange,
  type DurationRange,
} from './time';

/** The subset of recipe data the view needs (image is handled by the page). */
export interface RecipeInput {
  title: string;
  subtitle?: string;
  description: string;
  servings: number;
  yieldLabel?: string;
  time: { prep?: string; cook?: string; total: string };
  heat?: { method: string; temp: string };
  course: string;
  cuisine?: string;
  protein?: string[];
  equipment?: string[];
  keywords?: string[];
  source?: { name: string; url?: string };
  added: string;
  updated?: string;
  ingredients: IngredientEntry[];
  steps: Step[];
}

export interface IngredientView {
  key: string;
  qty?: ParsedQuantity;
  unit?: string;
  item: string;
  note?: string;
  optional: boolean;
  scale: boolean;
  recipe?: { slug: string; title?: string };
}

export interface IngredientGroupView {
  name?: string;
  items: IngredientView[];
}

export interface TextValue {
  text: string;
  spoken: string;
}

export type TimeValue = TextValue & { range: DurationRange };

export interface StepView {
  n: number;
  id: string;
  title?: string;
  text: string;
  optional: boolean;
  timer?: { seconds: number; label: string };
  doneness?: { temp?: TextValue; where?: string; cues: string[] };
}

export interface RecipeView {
  slug: string;
  title: string;
  subtitle?: string;
  description: string;
  servings: number;
  yieldLabel: string;
  time: { prep?: TimeValue; cook?: TimeValue; total: TimeValue; totalRange: DurationRange };
  heat?: { method: string; temp: TextValue };
  /** Final doneness target, for the facts row */
  doneAt?: TextValue;
  labels: { course: string; cuisine?: string; protein: string[]; equipment: string[] };
  ingredients: IngredientGroupView[];
  steps: StepView[];
  source?: { name: string; url?: string };
  added: string;
  updated?: string;
}

const lookup = (map: Record<string, string>, k: string) => map[k] ?? k;

function durationValue(s: string): TextValue & { range: DurationRange } {
  const range = parseDurationRange(s)!;
  return { text: formatDurationRange(range), spoken: formatDurationRange(range, 'long'), range };
}

function slugKey(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function ingredientView(ing: Ingredient, key: string, titles: Record<string, string> = {}): IngredientView {
  return {
    key,
    qty: parseQuantity(ing.qty),
    unit: ing.unit,
    item: ing.item,
    note: ing.note,
    optional: !!ing.optional,
    scale: ing.scale !== false,
    recipe: ing.recipe ? { slug: ing.recipe, title: titles[ing.recipe] } : undefined,
  };
}

export function buildRecipeView(slug: string, r: RecipeInput, recipeTitles: Record<string, string> = {}): RecipeView {
  // Group consecutive ungrouped ingredients into anonymous groups.
  const groups: IngredientGroupView[] = [];
  const seen = new Map<string, number>();
  const keyFor = (item: string) => {
    const base = slugKey(item) || 'item';
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };
  for (const entry of r.ingredients) {
    if ('group' in entry) {
      groups.push({ name: entry.group, items: entry.items.map((i) => ingredientView(i, keyFor(i.item), recipeTitles)) });
    } else {
      const last = groups.at(-1);
      const view = ingredientView(entry, keyFor(entry.item), recipeTitles);
      if (last && last.name === undefined) last.items.push(view);
      else groups.push({ items: [view] });
    }
  }

  const steps: StepView[] = r.steps.map((s, i) => {
    const title = s.title?.replace(/[.:]\s*$/, '');
    const temp = s.doneness?.temp ? parseTemperatureRange(s.doneness.temp) : undefined;
    return {
      n: i + 1,
      id: `step-${i + 1}`,
      title: s.title,
      text: s.text,
      optional: !!s.optional,
      timer: s.timer ? { seconds: parseDuration(s.timer.duration)!, label: s.timer.label ?? title ?? `Step ${i + 1}` } : undefined,
      doneness: s.doneness
        ? { temp: temp ? formatTemperatureRange(temp) : undefined, where: s.doneness.where, cues: s.doneness.cues ?? [] }
        : undefined,
    };
  });

  const lastDoneness = [...steps].reverse().find((s) => s.doneness?.temp);
  const heatTemp = r.heat ? parseTemperatureRange(r.heat.temp) : undefined;
  const total = durationValue(r.time.total);

  return {
    slug,
    title: r.title,
    subtitle: r.subtitle,
    description: r.description,
    servings: r.servings,
    yieldLabel: r.yieldLabel ?? 'servings',
    time: {
      prep: r.time.prep ? durationValue(r.time.prep) : undefined,
      cook: r.time.cook ? durationValue(r.time.cook) : undefined,
      total,
      totalRange: total.range,
    },
    heat: r.heat && heatTemp ? { method: r.heat.method, temp: formatTemperatureRange(heatTemp) } : undefined,
    doneAt: lastDoneness?.doneness?.temp,
    labels: {
      course: lookup(COURSES, r.course),
      cuisine: r.cuisine ? lookup(CUISINES, r.cuisine) : undefined,
      protein: (r.protein ?? []).map((p) => lookup(PROTEINS, p)),
      equipment: (r.equipment ?? []).map((e) => lookup(EQUIPMENT, e)),
    },
    ingredients: groups,
    steps,
    source: r.source,
    added: r.added,
    updated: r.updated,
  };
}

/** Plain-text ingredient line (for JSON-LD and cook-mode summaries). */
export function ingredientText(i: IngredientView, factor = 1): string {
  const parts: string[] = [];
  if (i.qty) {
    const q = i.scale ? { min: i.qty.min * factor, max: i.qty.max && i.qty.max * factor } : i.qty;
    parts.push(formatQty(q));
    if (i.unit) parts.push(i.unit);
  }
  parts.push(i.item);
  let s = parts.join(' ');
  if (i.note) s += `, ${i.note}`;
  if (i.optional) s += ' (optional)';
  return s;
}

function formatQty(q: ParsedQuantity) {
  return formatQuantity(q).text;
}
