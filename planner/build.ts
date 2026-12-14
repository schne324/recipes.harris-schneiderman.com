/**
 * Turns recipe files into the planner's data file (planner/recipes.json): each recipe's planner
 * facts plus its ingredients matched to catalog keys, so the page can merge them into one list.
 *
 * The page carries its own copy of normalize() and match() for items typed into the list by
 * hand; keep the two in step.
 */
import { isGroup, type Ingredient, type RecipeData } from '../src/content/schema';
import { parseQuantity } from '../src/lib/quantity';
import { parseDurationRange } from '../src/lib/time';
import { AISLES, BREAKFAST_IDEAS, CATALOG, LUNCH_IDEAS, PAIRINGS, QUICK_RECIPES, type AisleId, type CatalogEntry, type MealIdea } from './catalog';

export const SITE_URL = 'https://recipes.harris-schneiderman.com';

export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Every catalog phrase, longest first, so the most specific phrase wins. */
const PHRASES = CATALOG.flatMap((e) => e.match.map((p) => ({ p: normalize(p), e }))).sort((a, b) => b.p.length - a.p.length);

export function match(item: string): CatalogEntry | undefined {
  const s = ` ${normalize(item)} `;
  return PHRASES.find(({ p }) => s.includes(` ${p} `))?.e;
}

/**
 * Split an ingredient line into the things you'd buy: "salt + freshly ground pepper" is two;
 * "cilantro and rice" and "spicy mayo, eel sauce and sriracha" split when every part is known;
 * "apple juice or cider vinegar" is the first choice.
 */
export function splitItem(item: string): string[] {
  const plus = item.split(/\s*\+\s*/).filter(Boolean);
  if (plus.length > 1) return plus.flatMap(splitItem);
  const list = item.split(/\s*,\s*|\s+and\s+/i).filter(Boolean).map(firstChoice);
  if (list.length > 1 && list.every((p) => match(p))) {
    const seen = new Set<string>();
    return list.filter((p) => !seen.has(match(p)!.key) && !!seen.add(match(p)!.key));
  }
  return [firstChoice(item)];
}

function firstChoice(item: string): string {
  const or = item.split(/\s+or\s+/i);
  return or.length > 1 && !match(item) && match(or[0]) ? or[0] : item;
}

const UNITS: Record<string, string> = {
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
  tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
  cup: 'cup', cups: 'cup',
  lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
  oz: 'oz', ounce: 'oz', ounces: 'oz',
  clove: 'clove', cloves: 'clove',
  can: 'can', cans: 'can',
};

export function normalizeUnit(unit: string | undefined, item: string): string | undefined {
  if (unit) return UNITS[unit.toLowerCase()] ?? unit.toLowerCase();
  if (/\bcloves?\b/i.test(item)) return 'clove';
  if (/\bcans?\b/i.test(item)) return 'can';
  return undefined;
}

export interface PlannerIngredient {
  key: string;
  /** As written in the recipe, for the "used in" detail. */
  text: string;
  min?: number;
  max?: number;
  unit?: string;
  optional?: boolean;
  /** false: "to taste" or "for the pan"; shown without an amount. */
  scale?: boolean;
  recipe?: string;
}

export interface PlannerRecipe {
  slug: string;
  title: string;
  /** The recipe's page on the site; absent for built-in quick meals. */
  url?: string;
  course: string;
  rotation?: string;
  cuisine?: string;
  protein: string[];
  servings: number;
  yieldLabel?: string;
  /** Total time in minutes (upper end of a range). */
  minutes: number;
  /** Recipes this one uses as ingredients, like a sauce. */
  links: string[];
  ingredients: PlannerIngredient[];
}

export interface PlannerItem {
  key: string;
  name: string;
  aisle: AisleId;
  pantry?: boolean;
  skip?: boolean;
  /** Normalized phrases, for matching items typed into the page. */
  match?: string[];
}

export interface PlannerData {
  generated: string;
  aisles: { id: string; label: string }[];
  /** Catalog entries plus one entry per unmatched ingredient (aisle "other"). */
  items: PlannerItem[];
  breakfastIdeas: MealIdea[];
  lunchIdeas: MealIdea[];
  recipes: PlannerRecipe[];
}

/** Key for an ingredient no catalog entry covers: its own normalized name. */
export const looseKey = (item: string) => `x-${normalize(item).replace(/ /g, '-')}`;

function flatten(entries: RecipeData['ingredients']): Ingredient[] {
  return entries.flatMap((e) => (isGroup(e) ? e.items : [e]));
}

export function buildPlannerData(recipes: { slug: string; data: RecipeData }[], today: string): PlannerData {
  const loose = new Map<string, PlannerItem>();
  // A line that links to another recipe (garlic sauce) is shopped for through that recipe.
  const toPlanner = (list: Ingredient[]) => list.filter((ing) => !ing.recipe).flatMap((ing): PlannerIngredient[] => {
      const parts = splitItem(ing.item);
      return parts.map((part, i) => {
        const entry = match(part);
        let key = entry?.key;
        if (!key) {
          key = looseKey(part);
          if (!loose.has(key)) loose.set(key, { key, name: part.trim().replace(/^./, (c) => c.toUpperCase()), aisle: 'other' });
        }
        // Only the first part of a split line carries the amount ("salt + pepper" has one).
        const q = i === 0 ? parseQuantity(ing.qty) : undefined;
        return {
          key,
          text: [ing.qty, ing.unit, ing.item].filter((x) => x !== undefined).join(' '),
          min: q?.min,
          max: q?.max,
          unit: q ? normalizeUnit(ing.unit, part) : undefined,
          optional: ing.optional || undefined,
          scale: ing.scale === false || parts.length > 1 ? false : undefined,
          recipe: ing.recipe,
        };
      });
    });
  const out: PlannerRecipe[] = recipes.map(({ slug, data }) => {
    const all = flatten(data.ingredients);
    const ingredients = toPlanner(all);
    const total = parseDurationRange(data.time.total);
    return {
      slug,
      title: data.title,
      url: `${SITE_URL}/recipes/${slug}/`,
      course: data.course,
      rotation: data.rotation ?? (data.course === 'main' ? 'everyday' : undefined),
      cuisine: data.cuisine,
      protein: data.protein ?? [],
      servings: data.servings,
      yieldLabel: data.yieldLabel,
      minutes: total ? Math.round((total.max ?? total.min) / 60) : 0,
      links: [...new Set([...all.flatMap((i) => (i.recipe ? [i.recipe] : [])), ...(PAIRINGS[slug] ?? [])])],
      ingredients,
    };
  });
  for (const q of QUICK_RECIPES) {
    out.push({
      slug: q.slug,
      title: q.title,
      course: q.course,
      rotation: q.rotation ?? (q.course === 'main' ? 'everyday' : undefined),
      protein: q.protein ?? [],
      servings: q.servings,
      minutes: q.minutes,
      links: [],
      ingredients: toPlanner(q.ingredients as Ingredient[]),
    });
  }
  return {
    generated: today,
    aisles: AISLES.map((a) => ({ ...a })),
    items: [...CATALOG.map((e) => ({ ...e, match: e.match.map(normalize) })), ...loose.values()],
    breakfastIdeas: BREAKFAST_IDEAS,
    lunchIdeas: LUNCH_IDEAS,
    recipes: out.sort((a, b) => a.title.localeCompare(b.title)),
  };
}
