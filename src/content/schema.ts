/**
 * The recipe schema. Shared by the Astro build (src/content.config.ts),
 * `npm run validate` (scripts/validate.ts) and the local admin.
 *
 * Error messages are written for a human reading a terminal: say what's wrong and how to fix it.
 */
import { z } from 'zod';
import { COURSES, CUISINES, EQUIPMENT, PROTEINS, ROTATIONS } from './facets';
import { isValidQuantity } from '../lib/quantity';
import { parseDuration, parseDurationRange, parseTemperatureRange } from '../lib/time';

// ---------- helpers ----------

function distance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

export function suggest(value: string, options: string[]): string | undefined {
  const v = value.toLowerCase();
  const prefix = options.find((o) => o.startsWith(v) || v.startsWith(o));
  if (prefix) return prefix;
  let best: string | undefined;
  let bestD = Infinity;
  for (const o of options) {
    const d = distance(v, o);
    if (d < bestD) [best, bestD] = [o, d];
  }
  return bestD <= Math.max(2, Math.floor(v.length / 3)) ? best : undefined;
}

function facet(name: string, values: Record<string, string>) {
  const keys = Object.keys(values);
  return z.string({ error: `${name} is required. Use one of: ${keys.join(', ')}.` }).superRefine((v, ctx) => {
    if (keys.includes(v)) return;
    const s = suggest(v, keys);
    ctx.addIssue({
      code: 'custom',
      message:
        `"${v}" isn't a known ${name} value.` +
        (s ? ` Did you mean "${s}"?` : ` Use one of: ${keys.join(', ')}.`) +
        ` (Add new values in src/content/facets.ts.)`,
    });
  });
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const nonEmpty = (field: string) =>
  z.string({ error: `${cap(field)} is required.` }).trim().min(1, `${cap(field)} can't be empty.`);

const duration = z
  .string({ error: 'Expected a duration like 30m, 2h or 2h30m.' })
  .refine((s) => parseDuration(s) !== undefined, { error: (iss) => `"${String(iss.input)}" isn't a duration. Use forms like 30m, 2h, 2h30m.` });

const durationOrRange = z
  .string({ error: 'Expected a duration like 45m or a range like 4h-5h.' })
  .refine((s) => parseDurationRange(s) !== undefined, {
    error: (iss) =>
      iss.input === ''
        ? 'Total time is required, like 45m or 4h-5h.'
        : `"${String(iss.input)}" isn't a duration or range. Use forms like 45m, 2h30m or 4h-5h (smaller first).`,
  });

const temperature = z
  .string({ error: 'Expected a temperature like 275F or a range like 195F-203F.' })
  .refine((s) => parseTemperatureRange(s) !== undefined, { error: (iss) => `"${String(iss.input)}" isn't a temperature. Use forms like 275F, 135C or 195F-203F (same unit, smaller first).` });

const quantity = z
  .union([z.number(), z.string()], { error: 'qty must be a number or text like 1/2, 1 1/2 or 3-5.' })
  .refine((q) => isValidQuantity(q), { error: (iss) => `qty "${String(iss.input)}" isn't a quantity. Use forms like 2, 0.5, 1/2, 1 1/2 or 3-5. Put words like "to taste" in note and set scale: false.` });

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const slug = z.string().regex(SLUG_RE, 'Slugs are lowercase words joined by hyphens, like "dry-rub".');

const isoDate = z.preprocess(
  (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v),
  z
    .string({ error: 'Expected a date like 2026-12-12.' })
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Dates look like 2026-12-12.'),
);

// ---------- pieces ----------

export const ingredientSchema = z
  .object({
    qty: quantity.optional(),
    unit: z.string().trim().min(1).optional(),
    item: nonEmpty('Ingredient item'),
    note: z.string().trim().min(1).optional(),
    optional: z.boolean().optional(),
    recipe: slug.optional(),
    scale: z.boolean().optional(),
  })
  .strict()
  .superRefine((ing, ctx) => {
    if (ing.unit && ing.qty === undefined)
      ctx.addIssue({ code: 'custom', path: ['unit'], message: `unit "${ing.unit}" needs a qty.` });
  });

export const ingredientGroupSchema = z
  .object({
    group: nonEmpty('Group name'),
    items: z.array(ingredientSchema).min(1, 'An ingredient group needs at least one item.'),
  })
  .strict();

/**
 * An entry is either an ingredient or a { group, items } block. We dispatch on shape rather than
 * using z.union so errors point at the real problem (e.g. a bad qty) instead of "no union matched".
 */
export const ingredientEntrySchema = z
  .custom<z.infer<typeof ingredientSchema> | z.infer<typeof ingredientGroupSchema>>(
    (v) => typeof v === 'object' && v !== null && !Array.isArray(v),
    { message: 'Each ingredient must be an object with at least an item (or a { group, items } block).' },
  )
  .superRefine((v, ctx) => {
    const schema = 'group' in (v as object) ? ingredientGroupSchema : ingredientSchema;
    const r = schema.safeParse(v);
    if (!r.success) for (const issue of r.error.issues) ctx.addIssue({ ...issue, code: 'custom', message: formatIssue(issue) } as never);
  });

export const stepSchema = z
  .object({
    title: z.string().trim().min(1).optional(),
    text: nonEmpty('Step text'),
    optional: z.boolean().optional(),
    timer: z
      .object({ duration, label: z.string().trim().min(1).optional() })
      .strict()
      .optional(),
    doneness: z
      .object({
        temp: temperature.optional(),
        where: z.string().trim().min(1).optional(),
        cues: z.array(nonEmpty('Doneness cue')).optional(),
      })
      .strict()
      .refine((d) => d.temp || d.cues?.length, 'doneness needs a temp, cues, or both.')
      .optional(),
  })
  .strict();

// ---------- recipe ----------

/** `imageSrc` is the image() helper inside Astro, a plain string elsewhere. */
export function makeRecipeSchema<I extends z.ZodType>(imageSrc: I) {
  return z
    .object({
      title: nonEmpty('title'),
      subtitle: z.string().trim().min(1).optional(),
      description: nonEmpty('description').max(200, 'description should be 200 characters or fewer (it shows on cards and in search results).'),
      servings: z
        .number({ error: 'servings must be a whole number, like 4.' })
        .int('servings must be a whole number, like 4.')
        .positive('servings must be at least 1.'),
      yieldLabel: z.string().trim().min(1).optional(),
      time: z
        .object(
          {
            prep: durationOrRange.optional(),
            cook: durationOrRange.optional(),
            total: durationOrRange,
          },
          { error: 'time is required, with at least total (e.g. time: { total: 45m }).' },
        )
        .strict(),
      heat: z
        .object({ method: nonEmpty('heat.method'), temp: temperature })
        .strict()
        .optional(),
      course: facet('course', COURSES),
      rotation: facet('rotation', ROTATIONS).optional(),
      cuisine: facet('cuisine', CUISINES).optional(),
      protein: z.array(facet('protein', PROTEINS)).optional(),
      equipment: z.array(facet('equipment', EQUIPMENT)).optional(),
      keywords: z.array(z.string().trim().min(1)).optional(),
      image: z
        .object({
          src: imageSrc,
          alt: z.string({ error: 'image.alt is required: describe the photo, or set decorative: true and alt: "".' }),
          decorative: z.boolean().optional(),
        })
        .strict()
        .refine((i) => i.decorative || i.alt.trim().length > 0, {
          message: 'image.alt is empty. Describe what the photo shows (or set decorative: true).',
          path: ['alt'],
        })
        .optional(),
      source: z
        .object({ name: nonEmpty('source.name'), url: z.url('source.url must be a full URL (https://…).').optional() })
        .strict()
        .optional(),
      added: isoDate,
      updated: isoDate.optional(),
      ingredients: z.array(ingredientEntrySchema).min(1, 'A recipe needs at least one ingredient.'),
      steps: z.array(stepSchema).min(1, 'A recipe needs at least one step.'),
    })
    .strict();
}

/** Schema used outside Astro: image.src is a relative path string. */
export const recipeFileSchema = makeRecipeSchema(
  z.string().regex(/^\.\/[\w.-]+\.(jpe?g|png|webp|avif)$/i, 'image.src should be a file next to index.md, like ./hero.jpg'),
);

export type RecipeData = z.infer<typeof recipeFileSchema>;
export type Ingredient = z.infer<typeof ingredientSchema>;
export type IngredientGroup = z.infer<typeof ingredientGroupSchema>;
export type IngredientEntry = z.infer<typeof ingredientEntrySchema>;
export type Step = z.infer<typeof stepSchema>;

export const isGroup = (e: IngredientEntry): e is IngredientGroup => 'group' in e;

/** Format zod issues as "path: message" lines. */
export function formatIssues(error: z.ZodError): { path: string; message: string }[] {
  return error.issues.map((i) => ({
    path: i.path
      .map((p, idx) => (typeof p === 'number' ? `[${p}]` : idx === 0 ? String(p) : `.${String(p)}`))
      .join('') || '(top level)',
    message: formatIssue(i),
  }));
}

function formatIssue(i: z.core.$ZodIssue): string {
  return i.code === 'unrecognized_keys'
    ? `Unknown field(s): ${i.keys.join(', ')}. Check the spelling (see ADDING-RECIPES.md).`
    : i.message;
}
