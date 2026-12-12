/** Build-time data access for Astro pages. */
import { getCollection, type CollectionEntry } from 'astro:content';
import { buildRecipeView, type RecipeView } from './recipe-view';

export type RecipeEntry = CollectionEntry<'recipes'>;

export async function getRecipes(): Promise<RecipeEntry[]> {
  const all = await getCollection('recipes');
  // Newest first, then title
  return all.sort((a, b) => b.data.added.localeCompare(a.data.added) || a.data.title.localeCompare(b.data.title));
}

export function titleMap(entries: RecipeEntry[]): Record<string, string> {
  return Object.fromEntries(entries.map((e) => [e.id, e.data.title]));
}

export function toView(entry: RecipeEntry, titles: Record<string, string>): RecipeView {
  const { image: _image, ...data } = entry.data;
  return buildRecipeView(entry.id, data, titles);
}


/** Pick a color block (1–3) deterministically from the slug. */
export function blockFor(slug: string): 1 | 2 | 3 {
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return ((h % 3) + 1) as 1 | 2 | 3;
}
