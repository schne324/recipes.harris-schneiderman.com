/**
 * npm run planner: writes planner/recipes.json from the recipe files, for the dinner planner
 * artifact. Republish that file to the artifact after adding recipes (see planner/README.md).
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { recipeFileSchema } from '../src/content/schema';
import { listSlugs, readRecipeFile, ROOT, validateAll } from '../src/lib/recipe-files';
import { buildPlannerData } from '../planner/build';

const { problems } = validateAll();
if (problems.length) {
  console.error('Recipes have problems; run npm run validate first.');
  process.exit(1);
}

const recipes = listSlugs().map((slug) => ({ slug, data: recipeFileSchema.parse(readRecipeFile(slug).data) }));
const d = new Date();
const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const data = buildPlannerData(recipes, today);
const out = path.join(ROOT, 'planner/recipes.json');
writeFileSync(out, JSON.stringify(data) + '\n');

const unmatched = data.items.filter((i) => i.key.startsWith('x-'));
console.log(`✔ ${data.recipes.length} recipes → ${path.relative(ROOT, out)}`);
if (unmatched.length)
  console.log(`  ${unmatched.length} ingredient(s) not in planner/catalog.ts (listed under "Other"): ${unmatched.map((i) => i.name).join(', ')}`);
