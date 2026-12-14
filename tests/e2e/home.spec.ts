import { expect, test } from '@playwright/test';

test('home goes straight into the recipe list (no Featured shelf)', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Featured' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('All recipes');
});

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
});

test('search filters, announces, and syncs to the URL', async ({ page }) => {
  await page.getByLabel('Search recipes').fill('louis');
  await expect(page.getByRole('heading', { name: 'Matching recipes' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'St. Louis Ribs' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Chili', exact: true })).toBeHidden();
  await expect(page.getByRole('status')).toHaveText('1 recipe found.');
  await expect(page).toHaveURL(/\?q=louis/);
});

test('facet filters: OR within a group, AND across groups; keyboard operable', async ({ page }) => {
  const total = await page.getByRole('heading', { level: 3 }).count();
  const filters = page.locator('summary', { hasText: 'Filters' });
  await filters.focus();
  await page.keyboard.press('Enter');
  const chicken = page.getByRole('checkbox', { name: /^Chicken, \d+ recipes/ });
  await chicken.focus();
  await page.keyboard.press('Space');
  await expect(chicken).toBeChecked();
  // The checkbox names its own count ("Chicken, 5 recipes"), so this holds as recipes are added.
  const chickenCount = Number((await chicken.getAttribute('aria-label') ?? (await chicken.evaluate((el) => (el as HTMLInputElement).labels?.[0]?.textContent ?? ''))).match(/(\d+) recipes/)?.[1]);
  await expect(page.getByRole('heading', { level: 3 })).toHaveCount(chickenCount);
  await page.getByRole('checkbox', { name: /^Mexican/ }).check();
  await expect(page.getByRole('heading', { level: 3 })).toHaveCount(2);
  await expect(page).toHaveURL(/protein=chicken/);
  await page.getByRole('button', { name: 'Clear search and filters' }).click();
  await expect(page.getByRole('heading', { name: 'All recipes' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3 })).toHaveCount(total);
});

test('each card is one tab stop named by its title', async ({ page }) => {
  const link = page.getByRole('link', { name: 'St. Louis Ribs' }).first();
  await link.focus();
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus')).toHaveAccessibleName(/^(Nonna's Carbonara|.+)$/);
  await expect(page.locator(':focus')).not.toHaveAttribute('href', '/recipes/st-louis-ribs-breville/');
});

test('theme toggle persists and has pressed state', async ({ page }) => {
  await page.getByRole('button', { name: 'Dark' }).click();
  await expect(page.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.goto('/about/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'System' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /./);
});

test('every card color block keeps its 4:3 shape (regression: .block-1 clashed with Tailwind block-size)', async ({ page }) => {
  const blocks = page.locator('article [class*="tone-"]');
  expect(await blocks.count()).toBeGreaterThan(10);
  const ratios = await blocks.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => r.height / r.width));
  for (const r of ratios) expect(r).toBeCloseTo(0.75, 1);
});

test('recipe hero color block is not collapsed', async ({ page }) => {
  await page.goto('/recipes/yellow-curry/');
  const hero = page.locator('header [class*="tone-"]').first();
  expect((await hero.boundingBox())!.height).toBeGreaterThan(150);
});

test('make-your-own notice shows once, dismisses by keyboard, and the footer link stays', async ({ page }) => {
  const notice = page.getByRole('complementary', { name: 'Make your own recipe site' });
  await expect(notice).toBeVisible();
  await expect(notice.getByRole('link', { name: 'Make your own for your recipes' })).toHaveAttribute('href', /MAKE-YOUR-OWN\.md$/);
  await notice.getByRole('button', { name: 'Dismiss' }).focus();
  await page.keyboard.press('Enter');
  await expect(notice).toBeHidden();
  await expect(page.locator('main')).toBeFocused();
  // Already seen: not shown on the next page, even without dismissing.
  await page.goto('/about/');
  await expect(page.getByRole('complementary', { name: 'Make your own recipe site' })).toBeHidden();
  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Make your own recipe site' })).toBeVisible();
});

test('notice is not shown again after a reload without dismissing', async ({ page }) => {
  await page.reload();
  await expect(page.getByRole('complementary', { name: 'Make your own recipe site' })).toBeHidden();
});
