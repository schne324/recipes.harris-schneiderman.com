import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatQuantity, parseQuantity, pluralizeUnit, scaleQuantity } from '../../src/lib/quantity';
import {
  formatClock,
  formatDurationRange,
  formatTemperatureRange,
  isoDuration,
  parseDuration,
  parseDurationRange,
  parseTemperatureRange,
} from '../../src/lib/time';
import { parseIngredientLine, parseIngredients, parseHumanDuration, parseStep, parseSteps } from '../../src/lib/parse';
import { formatIssues, recipeFileSchema } from '../../src/content/schema';
import { listSlugs, readRecipeFile, recipePath, serializeRecipe, validateAll } from '../../src/lib/recipe-files';
import { buildRecipeView } from '../../src/lib/recipe-view';
import { recipeJsonLd } from '../../src/lib/jsonld';
import { stripInlineMarkdown } from '../../src/lib/inline-md';

describe('quantities', () => {
  it.each([
    [1, { min: 1 }],
    [0.5, { min: 0.5 }],
    ['1/2', { min: 0.5 }],
    ['1 1/2', { min: 1.5 }],
    ['½', { min: 0.5 }],
    ['1½', { min: 1.5 }],
    ['3-5', { min: 3, max: 5 }],
    ['1/2-1', { min: 0.5, max: 1 }],
  ])('parses %j', (input, expected) => expect(parseQuantity(input)).toEqual(expected));

  it.each(['some', '', '5-3', '1/0', 0, -1])('rejects %j', (input) => expect(parseQuantity(input as never)).toBeUndefined());

  it('scales and formats as kitchen fractions', () => {
    expect(formatQuantity(scaleQuantity({ min: 0.5 }, 2)).text).toBe('1');
    expect(formatQuantity(scaleQuantity({ min: 1 }, 4 / 3)).text).toBe('1⅓');
    expect(formatQuantity(scaleQuantity({ min: 0.5 }, 1.5)).text).toBe('¾');
    expect(formatQuantity({ min: 3, max: 5 })).toMatchObject({ text: '3–5', spoken: '3 to 5' });
    expect(formatQuantity({ min: 1.5 }).spoken).toBe('1 and one half');
    expect(formatQuantity({ min: 12.4 }).text).toBe('12½');
    expect(formatQuantity({ min: 0.37 }).text).toBe('⅜');
  });

  it('pluralizes units', () => {
    expect(pluralizeUnit('cup', 2)).toBe('cups');
    expect(pluralizeUnit('tbsp', 2)).toBe('tbsp');
    expect(pluralizeUnit('pinch', 2)).toBe('pinches');
    expect(pluralizeUnit('rack', 1)).toBe('rack');
  });
});

describe('durations and temperatures', () => {
  it('parses durations', () => {
    expect(parseDuration('30m')).toBe(1800);
    expect(parseDuration('2h30m')).toBe(9000);
    expect(parseDuration('2.5 hr')).toBeUndefined();
    expect(parseDurationRange('4h-5h')).toEqual({ min: 14400, max: 18000 });
    expect(parseDurationRange('5h-4h')).toBeUndefined();
  });
  it('formats durations', () => {
    expect(formatDurationRange({ min: 14400, max: 18000 })).toBe('4–5 hr');
    expect(formatDurationRange({ min: 14400, max: 18000 }, 'long')).toBe('4 to 5 hours');
    expect(formatDurationRange({ min: 12600, max: 16200 })).toBe('3½–4½ hr');
    expect(formatDurationRange({ min: 2700 })).toBe('45 min');
    expect(isoDuration(9000)).toBe('PT2H30M');
    expect(isoDuration(1800)).toBe('PT30M');
    expect(isoDuration(7200)).toBe('PT2H');
    expect(formatClock(9000)).toBe('2:30:00');
    expect(formatClock(59.2)).toBe('1:00');
  });
  it('formats temperatures with a conversion', () => {
    expect(formatTemperatureRange(parseTemperatureRange('195F-203F')!)).toEqual({
      text: '195–203°F (91–95°C)',
      spoken: '195 to 203 degrees Fahrenheit',
    });
    expect(parseTemperatureRange('203F-195F')).toBeUndefined();
    expect(parseTemperatureRange('195F-95C')).toBeUndefined();
  });
});

describe('paste parser', () => {
  it.each([
    ['1 tbsp yellow mustard or oil (optional)', { qty: 1, unit: 'tbsp', item: 'yellow mustard or oil', optional: true }],
    ['1 1/2 cups (190g) flour, sifted', { qty: '1 1/2', unit: 'cup', item: 'flour', note: 'sifted (190g)' }],
    ['½ cup BBQ sauce', { qty: '1/2', unit: 'cup', item: 'BBQ sauce' }],
    ['3 – 5 drops liquid smoke', { qty: '3-5', unit: 'drop', item: 'liquid smoke' }],
    ['salt to taste', { item: 'salt', note: 'to taste', scale: false }],
    ['3/4 tsp sea salt or to taste', { qty: '3/4', unit: 'tsp', item: 'sea salt', note: 'or to taste' }],
    ['1/8 t nutmeg', { qty: '1/8', unit: 'tsp', item: 'nutmeg' }],
    ['2 T soy sauce', { qty: 2, unit: 'tbsp', item: 'soy sauce' }],
    ['- 2 cloves garlic, minced', { qty: 2, unit: 'clove', item: 'garlic', note: 'minced' }],
  ])('parses %j', (line, expected) => expect(parseIngredientLine(line)).toEqual(expected));

  it('groups on "Name:" lines', () => {
    expect(parseIngredients('1 egg\nSauce:\n1 cup tomatoes')).toEqual([
      { qty: 1, item: 'egg' },
      { group: 'Sauce', items: [{ qty: 1, unit: 'cup', item: 'tomatoes' }] },
    ]);
  });

  it('parses step titles, timers and doneness', () => {
    expect(parseStep('4. **Cook unwrapped.** Cook until ~165–170°F internal. *(Timer: 2.5 hr)*')).toEqual({
      title: 'Cook unwrapped.',
      text: 'Cook until ~165–170°F internal.',
      timer: { duration: '2h30m' },
      doneness: { temp: '165F-170F', where: 'internal' },
    });
    expect(parseStep('**Wrap (optional).** Seal in foil.')).toMatchObject({ title: 'Wrap.', optional: true });
    expect(parseStep('* **Rest.** Tent loosely.')).toMatchObject({ title: 'Rest.', text: 'Tent loosely.' });
    expect(parseSteps('One.\n\nTwo\nstill two.')).toHaveLength(2);
    expect(parseHumanDuration('1 hour 15 minutes')).toBe('1h15m');
    expect(parseHumanDuration('90 minutes')).toBe('1h30m');
  });
});

describe('schema and files', () => {
  it('all recipe files are valid', () => {
    expect(validateAll().problems).toEqual([]);
  });

  it('every recipe file round-trips through the serializer unchanged', () => {
    for (const slug of listSlugs()) {
      const { data, body } = readRecipeFile(slug);
      expect(serializeRecipe(recipeFileSchema.parse(data), body), slug).toBe(readFileSync(recipePath(slug), 'utf8'));
    }
  });

  it('gives readable errors with paths', () => {
    const { data } = readRecipeFile('st-louis-ribs-breville');
    const bad = structuredClone(data) as Record<string, any>;
    bad.course = 'mian';
    bad.steps[3].timer.duration = '2.5 hr';
    bad.ingredients[4].qty = 'some';
    bad.serves = 3;
    const r = recipeFileSchema.safeParse(bad);
    expect(r.success).toBe(false);
    const issues = formatIssues(r.error!);
    expect(issues).toEqual(
      expect.arrayContaining([
        { path: 'course', message: expect.stringContaining('Did you mean "main"?') },
        { path: 'steps[3].timer.duration', message: expect.stringContaining('"2.5 hr" isn\'t a duration') },
        { path: 'ingredients[4].qty', message: expect.stringContaining('qty "some" isn\'t a quantity') },
        { path: '(top level)', message: expect.stringContaining('Unknown field(s): serves') },
      ]),
    );
  });

  it('requires alt text when there is a photo', () => {
    const { data } = readRecipeFile('nonnas-carbonara');
    const bad = structuredClone(data) as Record<string, any>;
    bad.image.alt = '  ';
    const issues = formatIssues(recipeFileSchema.safeParse(bad).error!);
    expect(issues[0].path).toBe('image.alt');
  });
});

describe('view model and JSON-LD', () => {
  const { data } = readRecipeFile('st-louis-ribs-breville');
  const recipe = recipeFileSchema.parse(data);
  const view = buildRecipeView('st-louis-ribs-breville', recipe);

  it('builds facts and steps', () => {
    expect(view.time.total.text).toBe('4–5 hr');
    expect(view.doneAt?.text).toBe('195–203°F (91–95°C)');
    expect(view.steps.filter((s) => s.timer)).toHaveLength(5);
    expect(view.steps[4]).toMatchObject({ optional: true, title: 'Wrap.' });
  });

  it('produces a schema.org Recipe with Google-required fields', () => {
    const ld = recipeJsonLd(view, { url: 'https://example.com/r/', images: ['https://example.com/a.jpg'] });
    expect(ld).toMatchObject({
      '@type': 'Recipe',
      name: 'St. Louis Ribs in the Breville Smart Oven Air Fryer Pro',
      image: ['https://example.com/a.jpg'],
      totalTime: 'PT4H',
      recipeYield: ['3', '3 servings'],
    });
    expect(ld.recipeIngredient).toContain('½ cup BBQ sauce, for glazing (optional)');
    expect(ld.recipeInstructions[2]).toMatchObject({ '@type': 'HowToStep', name: 'Set up the oven' });
    expect(ld.recipeInstructions[2].text).not.toContain('**');
  });

  it('strips inline markdown', () => {
    expect(stripInlineMarkdown('**Bake**, *then* [rest](https://x.y)')).toBe('Bake, then rest');
  });
});

describe('color tokens (DESIGN.md §5.1)', () => {
  const css = readFileSync(new URL('../../src/styles/global.css', import.meta.url), 'utf8');
  const L = (h: string) => {
    const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a: string, b: string) => {
    const [x, y] = [L(a), L(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const block = (selector: string) => {
    const start = css.indexOf(selector);
    const body = css.slice(start, css.indexOf('}', start));
    return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
  };
  const light = block(':root {');
  const dark = { ...light, ...block(":root[data-theme='dark'] {") };

  for (const [name, t] of Object.entries({ light, dark })) {
    it(`${name}: text pairs ≥ 4.5:1, UI borders ≥ 3:1`, () => {
      for (const bg of ['bg', 'surface', 'raised']) {
        expect(ratio(t.ink, t[bg]), `ink/${bg}`).toBeGreaterThanOrEqual(4.5);
        expect(ratio(t.muted, t[bg]), `muted/${bg}`).toBeGreaterThanOrEqual(4.5);
        expect(ratio(t.accent, t[bg]), `accent/${bg}`).toBeGreaterThanOrEqual(4.5);
        expect(ratio(t.border, t[bg]), `border/${bg}`).toBeGreaterThanOrEqual(3);
      }
      expect(ratio(t['accent-ink'], t.accent)).toBeGreaterThanOrEqual(4.5);
      for (const n of [1, 2, 3]) expect(ratio(t[`block-${n}-ink`], t[`block-${n}`]), `block-${n}`).toBeGreaterThanOrEqual(4.5);
    });
  }
});
