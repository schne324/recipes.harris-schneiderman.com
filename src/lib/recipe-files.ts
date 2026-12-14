/**
 * Node-only helpers for reading/writing recipe files. Used by scripts/validate.ts and the admin.
 * Never imported by site pages.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Document, isMap, isSeq, parse as parseYaml, YAMLMap } from 'yaml';
import { formatIssues, isGroup, recipeFileSchema, SLUG_RE, type RecipeData } from '../content/schema';

export const ROOT = path.resolve(import.meta.dirname, '../..');
export const RECIPES_DIR = path.join(ROOT, 'src/content/recipes');

export interface RecipeFile {
  slug: string;
  data: unknown;
  body: string;
}

export interface Problem {
  file: string;
  path: string;
  message: string;
}

const FM_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

export function splitFrontmatter(src: string): { yaml: string; body: string } | undefined {
  const m = src.match(FM_RE);
  return m ? { yaml: m[1], body: m[2] } : undefined;
}

export function recipePath(slug: string) {
  return path.join(RECIPES_DIR, slug, 'index.md');
}

export function listSlugs(): string[] {
  if (!existsSync(RECIPES_DIR)) return [];
  return readdirSync(RECIPES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(recipePath(d.name)))
    .map((d) => d.name)
    .sort();
}

export function readRecipeFile(slug: string): RecipeFile {
  const src = readFileSync(recipePath(slug), 'utf8');
  const split = splitFrontmatter(src);
  if (!split) throw new Error('Missing frontmatter: the file must start with --- and a closing --- line.');
  return { slug, data: parseYaml(split.yaml), body: split.body.trim() };
}

/** Validate one recipe's data plus cross-file rules (image exists, linked recipes exist). */
export function validateRecipe(slug: string, data: unknown, allSlugs: string[]): Problem[] {
  const file = path.relative(ROOT, recipePath(slug));
  const problems: Problem[] = [];
  if (!SLUG_RE.test(slug))
    problems.push({ file, path: '(folder name)', message: `"${slug}" isn't a valid slug. Use lowercase words joined by hyphens.` });
  const r = recipeFileSchema.safeParse(data);
  if (!r.success) {
    for (const i of formatIssues(r.error)) problems.push({ file, ...i });
    return problems;
  }
  const recipe = r.data;
  if (recipe.image && !existsSync(path.join(RECIPES_DIR, slug, recipe.image.src)))
    problems.push({ file, path: 'image.src', message: `${recipe.image.src} doesn't exist next to index.md.` });
  recipe.ingredients.forEach((entry, gi) => {
    const items = isGroup(entry) ? entry.items.map((it, ii) => [it, `ingredients[${gi}].items[${ii}]`] as const) : [[entry, `ingredients[${gi}]`] as const];
    for (const [ing, p] of items) {
      if (ing.recipe && !allSlugs.includes(ing.recipe))
        problems.push({ file, path: `${p}.recipe`, message: `links to "${ing.recipe}", but there's no recipe with that slug.` });
      if (ing.recipe === slug) problems.push({ file, path: `${p}.recipe`, message: `a recipe can't link to itself.` });
    }
  });
  return problems;
}

export function validateAll(): { count: number; problems: Problem[] } {
  const slugs = listSlugs();
  const problems: Problem[] = [];
  for (const slug of slugs) {
    try {
      const { data } = readRecipeFile(slug);
      problems.push(...validateRecipe(slug, data, slugs));
    } catch (e) {
      problems.push({ file: path.relative(ROOT, recipePath(slug)), path: '(file)', message: `Couldn't parse: ${(e as Error).message}` });
    }
  }
  return { count: slugs.length, problems };
}

// ---------- writing ----------

const KEY_ORDER = [
  'title', 'subtitle', 'description', 'servings', 'yieldLabel', 'time', 'heat', 'course', 'rotation', 'cuisine', 'protein',
  'equipment', 'keywords', 'image', 'source', 'added', 'updated', 'ingredients', 'steps',
];
const INGREDIENT_ORDER = ['qty', 'unit', 'item', 'note', 'optional', 'recipe', 'scale'];
const STEP_ORDER = ['title', 'optional', 'text', 'timer', 'doneness'];

function ordered<T extends Record<string, unknown>>(obj: T, order: string[]): T {
  const out: Record<string, unknown> = {};
  for (const k of order) if (obj[k] !== undefined && obj[k] !== '' && !(Array.isArray(obj[k]) && (obj[k] as unknown[]).length === 0)) out[k] = obj[k];
  for (const k of Object.keys(obj)) if (!(k in out) && !order.includes(k) && obj[k] !== undefined) out[k] = obj[k];
  return out as T;
}

/** Normalize key order and drop empties so diffs stay stable. */
export function normalizeRecipe(data: RecipeData): RecipeData {
  const ing = (i: Record<string, unknown>) => ordered(i, INGREDIENT_ORDER);
  return ordered(
    {
      ...data,
      time: ordered(data.time, ['prep', 'cook', 'total']),
      ingredients: data.ingredients.map((e) => (isGroup(e) ? { group: e.group, items: e.items.map(ing) } : ing(e))),
      steps: data.steps.map((s) => ordered(s as Record<string, unknown>, STEP_ORDER)),
    } as Record<string, unknown>,
    KEY_ORDER,
  ) as RecipeData;
}

export function serializeRecipe(data: RecipeData, body: string): string {
  const doc = new Document(normalizeRecipe(data));
  const root = doc.contents as YAMLMap;
  const flow = (key: string) => {
    const n = root.get(key, true);
    if (isMap(n) || isSeq(n)) n.flow = true;
  };
  ['time', 'heat', 'protein', 'equipment', 'keywords', 'source'].forEach(flow);
  // Ingredient lines read best one per line: { qty: 1, unit: tbsp, item: … }
  const ings = root.get('ingredients', true);
  if (isSeq(ings))
    for (const entry of ings.items) {
      if (!isMap(entry)) continue;
      const items = entry.get('items', true);
      if (isSeq(items)) items.items.forEach((it) => isMap(it) && (it.flow = true));
      else entry.flow = true;
    }
  const steps = root.get('steps', true);
  if (isSeq(steps))
    for (const s of steps.items) {
      if (!isMap(s)) continue;
      const t = s.get('timer', true);
      if (isMap(t)) t.flow = true;
      const d = s.get('doneness', true);
      const cues = isMap(d) ? d.get('cues', true) : undefined;
      if (isSeq(cues)) cues.flow = false;
    }
  const yaml = doc.toString({ lineWidth: 0, flowCollectionPadding: true });
  return `---\n${yaml}---\n${body.trim() ? `\n${body.trim()}\n` : ''}`;
}
