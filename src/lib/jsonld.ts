import type { RecipeView } from './recipe-view';
import { ingredientText } from './recipe-view';
import { isoDuration } from './time';
import { stripInlineMarkdown } from './inline-md';

export const AUTHOR = { '@type': 'Person', name: 'Harris Schneiderman', url: 'https://harris-schneiderman.com' };

/** schema.org Recipe. Ranges use the lower bound (schema.org durations can't express ranges). */
export function recipeJsonLd(r: RecipeView, opts: { url: string; images: string[]; keywords?: string[] }) {
  const notes = r.steps.map((s) => ({
    '@type': 'HowToStep',
    position: s.n,
    name: s.title?.replace(/[.:]\s*$/, '') ?? `Step ${s.n}`,
    text:
      (s.optional ? '(Optional) ' : '') +
      stripInlineMarkdown(s.text) +
      (s.doneness?.temp ? ` Done at ${s.doneness.temp.text}${s.doneness.where ? `, ${s.doneness.where}` : ''}.` : ''),
    url: `${opts.url}#${s.id}`,
  }));
  return {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: r.subtitle ? `${r.title} ${r.subtitle}` : r.title,
    description: r.description,
    url: opts.url,
    ...(opts.images.length ? { image: opts.images } : {}),
    author: AUTHOR,
    datePublished: r.added,
    ...(r.updated ? { dateModified: r.updated } : {}),
    recipeYield: [String(r.servings), `${r.servings} ${r.yieldLabel}`],
    ...(r.time.prep ? { prepTime: isoDuration(r.time.prep.range.min) } : {}),
    ...(r.time.cook ? { cookTime: isoDuration(r.time.cook.range.min) } : {}),
    totalTime: isoDuration(r.time.totalRange.min),
    recipeCategory: r.labels.course,
    ...(r.labels.cuisine ? { recipeCuisine: r.labels.cuisine } : {}),
    keywords: [...(opts.keywords ?? []), ...r.labels.protein, ...r.labels.equipment].join(', '),
    recipeIngredient: r.ingredients.flatMap((g) => g.items.map((i) => ingredientText(i))),
    recipeInstructions: notes,
  };
}

/** Serialize for a <script type="application/ld+json">; escape "<" so content can't close the tag. */
export function jsonLdString(data: unknown) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
