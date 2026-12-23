import { test, expect } from 'playwright/test';
import { cleanupFunnelAccount } from './helpers/emulator';
import { createChildViaParentUI, passParentPinGuardIfPresent, signUpNewParent, type ParentAccount } from './helpers/flows';

/**
 * @parent-tabs — the parent app's four tabs (Home, Books, Orders, Account) replace the header's
 * Account menu. The Account tab shows the plan line from the server and signs out.
 */
test.describe('parent tabs @parent-tabs', () => {
  let account: ParentAccount | undefined;

  test.afterEach(async () => {
    if (account) {
      await cleanupFunnelAccount({ uid: account.uid });
      account = undefined;
    }
  });

  test('four tabs lead to their pages; Account shows the plan line and signs out', async ({ page }) => {
    test.setTimeout(120_000);
    account = await signUpNewParent(page, 'tabs');
    await createChildViaParentUI(page, account, 'Tab Kid');
    await passParentPinGuardIfPresent(page, account.pin, page.getByTestId('parent-home'));

    const tabs = page.getByTestId('parent-tabs');
    await expect(tabs).toBeVisible();
    await expect(page.getByTestId('parent-tab-home')).toHaveAttribute('aria-current', 'page');
    // No Account menu in the header any more.
    await expect(page.locator('[data-wiz-target="header-user-menu"]')).toHaveCount(0);

    await page.getByTestId('parent-tab-orders').click();
    await expect(page.getByRole('heading', { name: 'Printed book orders' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('parent-tab-orders')).toHaveAttribute('aria-current', 'page');

    await page.getByTestId('parent-tab-books').click();
    await page.waitForURL(/\/parent\/storybooks$/, { timeout: 15_000 });
    await expect(page.getByTestId('parent-tab-books')).toHaveAttribute('aria-current', 'page');
    // No books yet: the shelves give way to one empty card.
    await expect(page.getByText('No books yet')).toBeVisible({ timeout: 15_000 });

    // A child's stories open inside the parent app, not the child app.
    await page.getByTestId('parent-tab-home').click();
    await page.getByRole('link', { name: /Tab Kid/ }).first().click();
    await page.waitForURL(/\/parent\/children\/[^/]+$/, { timeout: 15_000 });
    await page.getByTestId('child-stories-link').click();
    await page.waitForURL(/\/parent\/children\/[^/]+\/stories$/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: /Tab Kid.s stories/ })).toBeVisible();
    await expect(page.getByTestId('parent-tabs')).toBeVisible();

    await page.getByTestId('parent-tab-account').click();
    await expect(page.getByRole('heading', { name: 'Account' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('account-plan-line')).toContainText(/left/, { timeout: 15_000 });
    await page.getByTestId('account-settings').click();
    await page.waitForURL(/\/parent\/settings$/);
    await expect(page.getByTestId('parent-tab-account')).toHaveAttribute('aria-current', 'page');

    await page.getByTestId('parent-tab-account').click();
    await page.getByTestId('account-sign-out').click();
    await page.waitForURL(/\/login/, { timeout: 15_000 });
  });
});
