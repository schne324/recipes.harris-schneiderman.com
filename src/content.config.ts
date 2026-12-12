import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { makeRecipeSchema } from './content/schema';

const recipes = defineCollection({
  // One folder per recipe: src/content/recipes/<slug>/index.md (+ optional hero image)
  loader: glob({
    pattern: '*/index.md',
    base: './src/content/recipes',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: ({ image }) => makeRecipeSchema(image()),
});

export const collections = { recipes };
