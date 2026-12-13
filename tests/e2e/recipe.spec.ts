import { expect, test } from '@playwright/test';

const RIBS = '/recipes/st-louis-ribs-breville/';

test.beforeEach(async ({ page }) => {
  await page.goto(RIBS);
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
});

test('skip link is the first tab stop and moves focus to main', async ({ page }) => {
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
});

test('serving scaler works by keyboard and announces once', async ({ page }) => {
  const inc = page.getByRole('button', { name: 'Increase servings' });
  await inc.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Serves')).toHaveValue('6');
  await expect(page.getByRole('checkbox', { name: /^2 racks St\. Louis/ })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /^1 cup BBQ sauce/ })).toBeVisible();
  // Not scaled: "dry rub" has scale: false
  await expect(page.getByRole('checkbox', { name: /^dry rub, enough/ })).toBeVisible();
  const status = page.locator('[role=status][aria-live=polite]:not(dialog *)');
  await expect(status).toHaveText('Scaled to 6 servings. Ingredient amounts updated.');

  // Decrease stops at 1 but keeps focus (aria-disabled rather than disabled)
  const dec = page.getByRole('button', { name: 'Decrease servings' });
  await dec.focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press('Enter');
  await expect(page.getByLabel('Serves')).toHaveValue('1');
  await expect(dec).toBeFocused();
  await expect(dec).toHaveAttribute('aria-disabled', 'true');
});

test('ingredient and step checkoff persists across reloads', async ({ page }) => {
  const ribs = page.getByRole('checkbox', { name: /St\. Louis–style spare ribs/ });
  await ribs.focus();
  await page.keyboard.press('Space');
  await expect(ribs).toBeChecked();
  await page.getByRole('checkbox', { name: 'Done with step 2' }).check();
  await page.reload();
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await expect(page.getByRole('checkbox', { name: /St\. Louis–style spare ribs/ })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Done with step 2' })).toBeChecked();
  await page.getByRole('button', { name: 'Clear checkmarks' }).click();
  await expect(page.getByRole('checkbox', { name: /St\. Louis–style spare ribs/ })).not.toBeChecked();
});

test('step timer: start, pause, reset by keyboard with announcements', async ({ page }) => {
  await page.clock.install();
  await page.reload();
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  const group = page.getByRole('group', { name: 'Rest and slice timer' });
  await group.getByRole('button', { name: /^Start Rest and slice timer/ }).focus();
  await page.keyboard.press('Enter');
  const status = page.locator('[role=status][aria-live=polite]:not(dialog *)');
  await expect(status).toHaveText('Rest and slice timer started, 10 minutes.');
  await page.clock.runFor(61_000);
  await expect(group.getByRole('timer')).toHaveText('8:59');
  await expect(group.getByRole('button', { name: 'Pause Rest and slice timer' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(status).toHaveText(/paused, 9 minutes left/);
  await expect(group.getByRole('button', { name: 'Resume Rest and slice timer' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.clock.runFor(10 * 60_000);
  await expect(group.getByRole('timer')).toHaveText('Done!');
  await expect(page.locator('[aria-live=assertive]:not(dialog *)')).toHaveText('Rest and slice timer done.');
  await group.getByRole('button', { name: 'Reset Rest and slice timer' }).click();
  await expect(group.getByRole('timer')).toHaveText('10:00');
});

test('cook mode: keyboard open, arrow keys, Escape returns focus', async ({ page }) => {
  const open = page.getByRole('button', { name: 'Start cook mode' });
  await open.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: /St\. Louis Ribs/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(/Step 1: Prep the rack/);
  await expect(page).toHaveURL(/#cook$/);
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(/Step 2: Season/);
  // Announcement comes from inside the dialog (outside is inert)
  await expect(dialog.locator('[role=status]')).toHaveText('Step 2 of 8: Season.');
  await expect(dialog.getByRole('group', { name: 'Season timer' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(/Step 1/);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
  await expect(page).not.toHaveURL(/#cook/);
});

test('cook mode: step buttons move focus to the new step heading', async ({ page }) => {
  await page.getByRole('button', { name: 'Cook from step 2' }).click();
  const dialog = page.getByRole('dialog', { name: /St\. Louis Ribs/ });
  const heading = dialog.getByRole('heading', { level: 2 });
  await expect(heading).toHaveText(/Step 2: Season/);
  await dialog.getByRole('button', { name: 'Next step' }).click();
  await expect(heading).toHaveText(/Step 3/);
  await expect(heading).toBeFocused();
  await dialog.getByRole('button', { name: 'Previous step' }).click();
  await expect(heading).toHaveText(/Step 2: Season/);
  await expect(heading).toBeFocused();
});

test('cook mode opens from the #cook URL', async ({ page }) => {
  await page.goto(`${RIBS}#cook`);
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('schema.org Recipe JSON-LD is present and valid JSON', async ({ page }) => {
  const raw = await page.locator('script[type="application/ld+json"]').textContent();
  const ld = JSON.parse(raw!);
  expect(ld['@type']).toBe('Recipe');
  for (const k of ['name', 'description', 'author', 'datePublished', 'totalTime', 'recipeYield', 'recipeIngredient', 'recipeInstructions'])
    expect(ld, k).toHaveProperty(k);
  expect(ld.recipeInstructions).toHaveLength(8);
});

test('recipes with photos ship optimized responsive images and JSON-LD images', async ({ page }) => {
  await page.goto('/recipes/nonnas-carbonara/');
  const sources = await page.locator('picture source').evaluateAll((s) => s.map((x) => x.getAttribute('type')));
  expect(sources).toEqual(expect.arrayContaining(['image/avif', 'image/webp']));
  const img = page.getByRole('img', { name: /Spaghetti carbonara/ });
  await expect(img).toHaveAttribute('width', /\d+/);
  await expect(img).toHaveAttribute('height', /\d+/);
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(ld.image).toHaveLength(3);
});

test('old URLs are listed in _redirects (served by Netlify, not astro preview)', async () => {
  const { readFileSync } = await import('node:fs');
  expect(readFileSync('dist/_redirects', 'utf8')).toContain('/Nonnas-Croquettes  /recipes/nonnas-croquettes/  301');
});
