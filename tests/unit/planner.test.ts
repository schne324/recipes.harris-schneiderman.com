import { describe, expect, it } from 'vitest';
import { buildPlannerData, match, normalizeUnit, splitItem } from '../../planner/build';
import { BREAKFAST_IDEAS, CATALOG, LUNCH_IDEAS, PAIRINGS, QUICK_RECIPES } from '../../planner/catalog';
import { recipeFileSchema } from '../../src/content/schema';
import { listSlugs, readRecipeFile } from '../../src/lib/recipe-files';

describe('planner matching', () => {
  it.each([
    ['ground black pepper', 'black-pepper'],
    ['small green bell pepper', 'bell-pepper'],
    ['ground cayenne pepper', 'cayenne'],
    ['crushed red pepper flakes', 'red-pepper-flakes'],
    ['garlic powder', 'garlic-powder'],
    ['fat cloves garlic', 'garlic'],
    ['onion powder', 'onion-powder'],
    ['green onions', 'green-onion'],
    ['extra large onion', 'onion'],
    ['jalapeño', 'jalapeno'],
    ['St. Louis–style spare ribs', 'ribs'],
    ['ground beef chuck', 'ground-beef'],
    ['meaty beef short ribs', 'short-ribs'],
    ['coarse kosher salt', 'salt'],
    ['egg yolks', 'eggs'],
    ['fresh breadcrumbs', 'bread'],
    ['fine dry breadcrumbs', 'breadcrumbs'],
  ])('%s → %s', (item, key) => expect(match(item)?.key).toBe(key));

  it('leaves unknown items unmatched', () => expect(match('dragonfruit')).toBeUndefined());

  it('splits combined lines', () => {
    expect(splitItem('salt + freshly ground pepper')).toEqual(['salt', 'freshly ground pepper']);
    expect(splitItem('cilantro and rice')).toEqual(['cilantro', 'rice']);
    expect(splitItem('apple juice or cider vinegar')).toEqual(['apple juice or cider vinegar']);
    expect(match(splitItem('yellow mustard or oil')[0])?.key).toBe('yellow-mustard');
    expect(splitItem('canola, vegetable or avocado oil')).toEqual(['canola']);
    expect(splitItem('macaroni and cheese')).toEqual(['macaroni and cheese']);
  });

  it('normalizes units', () => {
    expect(normalizeUnit('Tablespoons', 'x')).toBe('tbsp');
    expect(normalizeUnit(undefined, 'garlic cloves')).toBe('clove');
    expect(normalizeUnit(undefined, 'cans diced tomatoes')).toBe('can');
    expect(normalizeUnit(undefined, 'lemon')).toBeUndefined();
  });

  it('has unique keys and lunch ideas that point at real items', () => {
    const keys = CATALOG.map((e) => e.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const idea of [...BREAKFAST_IDEAS, ...LUNCH_IDEAS]) for (const k of idea.items) expect(keys).toContain(k.replace(/\?$/, ''));
  });
});

describe('buildPlannerData', () => {
  const recipes = listSlugs().map((slug) => ({ slug, data: recipeFileSchema.parse(readRecipeFile(slug).data) }));
  const data = buildPlannerData(recipes, '2026-12-13');

  it('includes every recipe, with mains defaulting to everyday rotation', () => {
    expect(data.recipes).toHaveLength(recipes.length + QUICK_RECIPES.length);
    for (const r of data.recipes) if (r.course === 'main') expect(['everyday', 'occasional', 'special']).toContain(r.rotation);
  });

  it('adds the quick meals, every ingredient matched to the catalog', () => {
    for (const q of QUICK_RECIPES) {
      const r = data.recipes.find((x) => x.slug === q.slug)!;
      expect(r.url).toBeUndefined();
      for (const i of r.ingredients) expect(i.key, `${q.title}: ${i.text}`).not.toMatch(/^x-/);
    }
  });

  it('pairs sides with dinners that exist', () => {
    const slugs = new Set(data.recipes.map((r) => r.slug));
    for (const [main, sides] of Object.entries(PAIRINGS)) {
      expect(slugs).toContain(main);
      for (const side of sides) expect(slugs).toContain(side);
      expect(data.recipes.find((r) => r.slug === main)!.links).toEqual(expect.arrayContaining(sides));
    }
  });

  it('gives every ingredient a key the page can look up', () => {
    const keys = new Set(data.items.map((i) => i.key));
    for (const r of data.recipes) for (const i of r.ingredients) expect(keys).toContain(i.key);
  });

  it('carries amounts only on the first part of a split line', () => {
    const r = buildPlannerData(
      [{ slug: 't', data: { ...recipes[0].data, ingredients: [{ qty: 1, unit: 'tsp', item: 'salt + pepper' }] } }],
      '2026-12-13',
    ).recipes[0];
    expect(r.ingredients.map((i) => [i.key, i.min, i.scale])).toEqual([
      ['salt', 1, false],
      ['black-pepper', undefined, false],
    ]);
  });

  it('records linked recipes', () => {
    const r = buildPlannerData(
      [{ slug: 'k', data: { ...recipes[0].data, ingredients: [{ item: 'garlic sauce', recipe: 'garlic-sauce' }] } }],
      '2026-12-13',
    ).recipes[0];
    expect(r.links).toEqual(['garlic-sauce']);
    expect(r.ingredients).toEqual([]);
  });
});
