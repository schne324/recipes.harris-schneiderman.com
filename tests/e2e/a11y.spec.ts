import { expect, test, type Page } from '@playwright/test';
import { expectNoViolations } from './axe';

/** Every page template, in each theme and at narrow + wide widths. */
const PAGES: { name: string; path: string; setup?: (page: Page) => Promise<void> }[] = [
  { name: 'home', path: '/' },
  {
    name: 'home, filters open and active',
    path: '/?course=main&protein=pork',
    setup: async (p) => {
      await expect(p.locator('summary', { hasText: 'Filters' })).toBeVisible();
      await expect(p.getByRole('heading', { name: 'Matching recipes' })).toBeVisible();
    },
  },
  { name: 'home, no results', path: '/?q=zzzzzz', setup: async (p) => void (await expect(p.getByText('No recipes match.')).toBeVisible()) },
  { name: 'recipe with photo', path: '/recipes/nonnas-carbonara/' },
  { name: 'recipe without photo, timers, doneness', path: '/recipes/st-louis-ribs-breville/' },
  { name: 'recipe with ingredient groups', path: '/recipes/chili-meatballs/' },
  {
    name: 'recipe, scaled + timer running + checked',
    path: '/recipes/st-louis-ribs-breville/',
    setup: async (p) => {
      await p.getByRole('button', { name: 'Increase servings' }).click();
      await p.getByRole('button', { name: /^Start Season timer/ }).click();
      await p.getByRole('checkbox', { name: /St\. Louis–style spare ribs/ }).check();
      await p.getByRole('checkbox', { name: 'Done with step 1' }).check();
      await expect(p.getByRole('region', { name: 'Active timers' })).toBeVisible();
    },
  },
  {
    name: 'cook mode open',
    path: '/recipes/st-louis-ribs-breville/',
    setup: async (p) => {
      await p.getByRole('button', { name: 'Start cook mode' }).click();
      await expect(p.getByRole('dialog')).toBeVisible();
      await p.getByRole('dialog').getByText('Ingredients').click();
    },
  },
  { name: 'about', path: '/about/' },
  { name: '404', path: '/this-page-does-not-exist/' },
];

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [320, 1280]) {
    test.describe(`${colorScheme} @ ${width}px`, () => {
      test.use({ colorScheme, viewport: { width, height: 900 } });
      for (const p of PAGES) {
        test(p.name, async ({ page }) => {
          await page.goto(p.path);
          // Islands hydrate on idle; wait until React has attached.
          await page.waitForLoadState('networkidle');
          await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
          await p.setup?.(page);
          await expectNoViolations(page, `${p.name} (${colorScheme}, ${width}px)`);
        });
      }
    });
  }
}

test('no horizontal scroll at 320px (WCAG 1.4.10 reflow)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const path of ['/', '/recipes/st-louis-ribs-breville/', '/recipes/beef-brisket/', '/about/']) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test('one h1 per page and no skipped heading levels', async ({ page }) => {
  for (const path of ['/', '/recipes/st-louis-ribs-breville/', '/recipes/chili-meatballs/', '/about/', '/nope/']) {
    await page.goto(path);
    const levels = await page.$$eval('h1, h2, h3, h4, h5, h6', (hs) =>
      hs.filter((h) => !h.closest('dialog:not([open])')).map((h) => Number(h.tagName[1])),
    );
    expect(levels.filter((l) => l === 1), path).toHaveLength(1);
    levels.forEach((l, i) => i && expect(l - levels[i - 1], `${path} heading ${i}`).toBeLessThanOrEqual(1));
  }
});

test('reduced motion: no transitions or animations run', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const moving = await page.$$eval('*', (els) =>
    els.filter((el) => {
      const s = getComputedStyle(el);
      return (s.animationName !== 'none' && s.animationDuration !== '0s') || (s.transitionDuration !== '0s' && s.transitionProperty !== 'none' && s.transitionProperty !== 'all');
    }).length,
  );
  expect(moving).toBe(0);
});
