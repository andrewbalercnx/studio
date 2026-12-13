import { test, expect } from 'playwright/test';

/**
 * @legal — the Terms and Privacy pages open without signing in, carry the
 * personal picture styles sections the upload statement links to, and signup
 * links to both.
 */
test.describe('terms and privacy pages @legal', () => {
  test('open signed out, with the uploaded-pictures sections, and are linked from signup', async ({ page }) => {
    await page.goto('/terms');
    await expect(page.getByRole('heading', { name: 'Terms of Service', level: 1 })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#uploaded-pictures')).toHaveText(/Pictures you upload to make your own style/);
    await expect(page).toHaveURL(/\/terms$/);

    await page.goto('/privacy');
    await expect(page.getByRole('heading', { name: 'Privacy Notice', level: 1 })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#uploaded-pictures')).toHaveText(/Pictures you upload to make your own style/);

    await page.goto('/signup');
    await expect(page.getByRole('link', { name: 'Terms', exact: true })).toHaveAttribute('href', '/terms');
    await expect(page.getByRole('link', { name: 'Privacy Notice' })).toHaveAttribute('href', '/privacy');
  });
});
