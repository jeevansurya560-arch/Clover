import { test, expect } from '@playwright/test';

test.describe('Clover Architectural Editorial Brutalism E2E Journey', () => {
  test('Full journey: Demo sign-in -> All 10 Distinct Bento Modules -> Expense Entry -> Mobile 375px', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');

    // 1. Auth screen
    await expect(page.getByText('One household. Shared ledger, chores, and decisions.')).toBeVisible();

    // 2. Demo login as Alex
    await page.getByRole('button', { name: /You/i }).click();

    // 3. Dashboard loads
    await expect(page.getByRole('heading', { name: 'DreamHouse' })).toBeVisible();

    // 4. Expenses & create entry
    await page.getByRole('button', { name: 'Expenses', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Household Expenses' })).toBeVisible();
    await page.getByRole('button', { name: 'Add Expense' }).click();
    await page.getByPlaceholder('e.g., Monthly Groceries & Produce').fill('Playwright Milk Run');
    await page.getByPlaceholder('1500').fill('420');
    await page.getByRole('button', { name: 'Save Expense' }).click();
    await expect(page.getByText('Playwright Milk Run').first()).toBeVisible();

    // 5. Settlements
    await page.getByRole('button', { name: 'Settlements', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Debt Settlements' })).toBeVisible();

    // 6. Bills
    await page.getByRole('button', { name: 'Bills', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Recurring & Utility Bills' })).toBeVisible();

    // 7. Shopping
    await page.getByRole('button', { name: 'Shopping', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Shared Shopping Lists' })).toBeVisible();

    // 8. Chores
    await page.getByRole('button', { name: 'Chores', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Household Chores' })).toBeVisible();

    // 9. Polls
    await page.getByRole('button', { name: 'Polls', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Household Polls' })).toBeVisible();

    // 10. Analytics
    await page.getByRole('button', { name: 'Analytics', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Financial Analytics' })).toBeVisible();

    // 11. Activity Feed
    await page.getByRole('button', { name: 'Activity Feed', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Household Activity Feed' })).toBeVisible();

    // 12. Household Settings
    await page.getByRole('button', { name: 'Household', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Household Directory & Settings' })).toBeVisible();
    await expect(page.getByText('DREAM2026')).toBeVisible();

    // 13. Mobile viewport (375x812) drawer & zero horizontal overflow check
    await page.setViewportSize({ width: 375, height: 812 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow).toBe(false);
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(page.getByRole('button', { name: 'Close navigation menu' })).toBeVisible();

    expect(errors).toEqual([]);
  });
});
