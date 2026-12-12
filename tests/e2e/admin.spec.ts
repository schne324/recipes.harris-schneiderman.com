import { expect, test } from '@playwright/test';
import { expectNoViolations } from './axe';

// These tests never save: they exercise the UI and client-side validation only.

test.describe('admin accessibility', () => {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(colorScheme, () => {
      test.use({ colorScheme, viewport: { width: 1440, height: 1000 } });

      test('recipe list', async ({ page }) => {
        await page.goto('/#/');
        await expect(page.getByRole('heading', { name: 'Recipes', level: 1 })).toBeVisible();
        await expectNoViolations(page, 'admin home');
      });

      test('edit form with live preview', async ({ page }) => {
        await page.goto('/#/edit/st-louis-ribs-breville');
        await expect(page.getByLabel('Title (required)')).toHaveValue('St. Louis Ribs');
        await expectNoViolations(page, 'admin edit');
      });

      test('new recipe with validation errors', async ({ page }) => {
        await page.goto('/#/new');
        await page.getByRole('button', { name: 'Save', exact: true }).click();
        await expect(page.getByRole('heading', { name: /problems to fix/ })).toBeVisible();
        await expectNoViolations(page, 'admin errors');
      });

      test('delete confirmation dialog', async ({ page }) => {
        await page.goto('/#/edit/chili');
        await page.getByRole('button', { name: 'Delete…' }).click();
        await expect(page.getByRole('dialog', { name: 'Delete Chili?' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
        await expectNoViolations(page, 'admin delete dialog');
        await page.keyboard.press('Escape');
      });

    });
  }
});

test('error summary takes focus and links to fields', async ({ page }) => {
  await page.goto('/#/new');
  await page.getByLabel('Title (required)').fill('Keyboard Test');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const summary = page.locator('[aria-labelledby=error-summary-heading]');
  await expect(summary).toBeFocused();
  await summary.getByRole('link', { name: /Total time is required/ }).click();
  await expect(page.getByLabel('Total time (required)')).toBeFocused();
  await expect(page.getByLabel('Total time (required)')).toHaveAttribute('aria-invalid', 'true');
});

test('paste-to-parse adds reviewable rows and announces', async ({ page }) => {
  await page.goto('/#/new');
  await page.getByLabel('Ingredient list').fill('1 tbsp yellow mustard (optional)\nSauce:\n½ cup BBQ sauce');
  await page.getByRole('button', { name: 'Parse and add ingredients' }).click();
  await expect(page.getByLabel('Item, ingredient 1')).toHaveValue('yellow mustard');
  await expect(page.getByLabel('Optional, ingredient 1')).toBeChecked();
  await expect(page.getByLabel('Group name')).toHaveValue('Sauce');
  await expect(page.getByLabel('Qty, ingredient 1')).toBeFocused();
  await expect(page.locator('body > div > [role=status], [role=status].sr-only').last()).toHaveText('Added 2 ingredients. Review them below.');
});

test('reorder by dragon-drop keyboard, move buttons and Alt+Arrow', async ({ page }) => {
  await page.goto('/#/edit/st-louis-ribs-breville');
  const items = page.locator('ol[aria-label=Ingredients] > li input[id$="-item"]');
  await expect(items.first()).toHaveValue('St. Louis–style spare ribs');

  // dragon-drop: Space to grab, ↓ to move, Space to drop
  await page.getByRole('button', { name: 'Reorder 1 rack St. Louis–style spare ribs' }).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expect(items.nth(1)).toHaveValue('St. Louis–style spare ribs');
  await expect(page.getByRole('button', { name: 'Reorder 1 rack St. Louis–style spare ribs' })).toBeFocused();

  // Escape cancels a keyboard move
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(items.nth(1)).toHaveValue('St. Louis–style spare ribs');

  // Single-pointer alternative (WCAG 2.5.7)
  const up = page.getByRole('button', { name: 'Move 1 rack St. Louis–style spare ribs up' });
  await up.click();
  await expect(items.first()).toHaveValue('St. Louis–style spare ribs');
  await expect(up).toBeFocused();
  await expect(up).toHaveAttribute('aria-disabled', 'true');

  // Alt+↓ from a text field
  await items.first().focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(items.nth(1)).toHaveValue('St. Louis–style spare ribs');
  await expect(items.nth(1)).toBeFocused();
});

test('API refuses other origins', async ({ request }) => {
  const res = await request.put('/__admin/api/recipes/chili', {
    headers: { origin: 'https://evil.example', 'x-recipe-admin': '1' },
    data: {},
  });
  expect(res.status()).toBe(403);
  const noHeader = await request.put('/__admin/api/recipes/chili', { data: {} });
  expect(noHeader.status()).toBe(403);
});
