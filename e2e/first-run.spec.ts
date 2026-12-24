import { test, expect } from 'playwright/test';
import { cleanupFunnelAccount, seedCatalog } from './helpers/emulator';
import { createChildViaParentUI, pickBirthday, signUpNewParent, type ParentAccount } from './helpers/flows';

/**
 * @first-run — what a new family sees first and what they can trust: the landing page states the
 * free plan from the server, signup goes straight to adding the first child, the photo step names
 * who handles photos, and a forgotten PIN is replaced after the password is checked again.
 */
test.describe('first run and trust @first-run', () => {
  let account: ParentAccount | undefined;

  test.beforeAll(async () => {
    await seedCatalog();
  });

  test.afterEach(async () => {
    if (account) {
      await cleanupFunnelAccount({ uid: account.uid });
      account = undefined;
    }
  });

  test('landing states the free plan; signup goes to setup; the photo step names its processors', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/');
    // The e2e free plan gives 1 story and 2 books for good.
    await expect(page.getByTestId('landing-free-offer')).toHaveText('1 story and 2 picture books free · No credit card needed', { timeout: 30_000 });

    await page.goto('/signup');
    await expect(page.getByTestId('signup-pin-help')).toContainText('grown-up pages');
    account = await signUpNewParent(page, 'first-run');
    await expect(page).toHaveURL(/\/parent\/setup$/);

    await page.getByLabel('Their name').fill('Rae First');
    await pickBirthday(page, 'May', String(new Date().getFullYear() - 5));
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    const notice = page.getByTestId('setup-photo-ai-notice');
    await expect(notice).toContainText('Gemini', { timeout: 15_000 });
    await expect(notice).toContainText('fal.ai');
    await expect(notice).toContainText('Google does not use them to improve its products');
    await expect(notice.getByRole('link', { name: 'How we handle photos' })).toHaveAttribute('href', '/privacy#processors');
  });

  test('signing up again with the same email says so in plain words', async ({ page }) => {
    test.setTimeout(90_000);
    account = await signUpNewParent(page, 'first-run-dup');
    await page.context().clearCookies();
    await page.evaluate(() => indexedDB.deleteDatabase('firebaseLocalStorageDb'));
    await page.goto('/signup');
    await page.getByLabel('Email').fill(account.email);
    await page.getByLabel('Password', { exact: true }).fill(account.password);
    await page.getByLabel('4-Digit Parent PIN').fill('1357');
    await page.getByLabel('Confirm PIN').fill('1357');
    await page.getByRole('button', { name: 'Sign Up' }).click();
    await expect(page.getByText('There is already an account with this email').first()).toBeVisible({ timeout: 30_000 });
  });

  test('Forgot your PIN? checks the password, then the new PIN unlocks', async ({ page }) => {
    test.setTimeout(150_000);
    account = await signUpNewParent(page, 'forgot-pin');
    await createChildViaParentUI(page, account, 'Ivy Forgot');
    const pinPrompt = page.getByRole('dialog').getByText('Enter Parent PIN');
    const home = page.getByTestId('parent-home');

    // A hand-over ends the PIN's grace window, so the way back asks for it.
    await page.getByRole('button', { name: 'Hand over to Ivy Forgot' }).click();
    await expect(page.getByRole('heading', { name: 'Hi, Ivy Forgot!' })).toBeVisible({ timeout: 15_000 });
    await page.goto('/parent');
    await expect(pinPrompt).toBeVisible({ timeout: 30_000 });

    await page.getByTestId('pin-forgot-link').click();
    const forgot = page.getByTestId('pin-forgot');
    await forgot.getByLabel('Password').fill('not-the-password');
    await forgot.getByLabel('New PIN', { exact: true }).fill('2468');
    await forgot.getByLabel('Confirm new PIN').fill('2468');
    await forgot.getByTestId('pin-forgot-save').click();
    await expect(forgot.getByRole('alert')).toContainText('incorrect', { timeout: 15_000 });

    await forgot.getByLabel('Password').fill(account.password);
    await forgot.getByTestId('pin-forgot-save').click();
    await expect(home).toBeVisible({ timeout: 30_000 });

    // The new PIN is the one that works now.
    await page.getByRole('button', { name: 'Hand over to Ivy Forgot' }).click();
    await expect(page.getByRole('heading', { name: 'Hi, Ivy Forgot!' })).toBeVisible({ timeout: 15_000 });
    await page.goto('/parent');
    await expect(pinPrompt).toBeVisible({ timeout: 30_000 });
    const dialog = page.getByRole('dialog');
    await dialog.locator('input[type="password"]').fill(account.pin);
    await dialog.getByRole('button', { name: 'Unlock' }).click();
    await expect(page.getByText(/incorrect|wrong/i).first()).toBeVisible({ timeout: 15_000 });
    await dialog.locator('input[type="password"]').fill('2468');
    await dialog.getByRole('button', { name: 'Unlock' }).click();
    await expect(home).toBeVisible({ timeout: 30_000 });
  });

  test('changing the PIN in Settings needs the current PIN', async ({ page }) => {
    test.setTimeout(120_000);
    account = await signUpNewParent(page, 'change-pin');
    await page.goto('/parent/settings');
    const current = page.getByLabel('Current PIN');
    await expect(current).toBeVisible({ timeout: 30_000 });

    await current.fill('9999');
    await page.getByLabel('New PIN', { exact: true }).fill('1357');
    await page.getByLabel('Confirm New PIN').fill('1357');
    await page.getByRole('button', { name: 'Change PIN' }).click();
    await expect(page.getByText('That is not your current PIN.').first()).toBeVisible({ timeout: 15_000 });

    await current.fill(account.pin);
    await page.getByRole('button', { name: 'Change PIN' }).click();
    await expect(page.getByText('Your PIN has been changed').first()).toBeVisible({ timeout: 15_000 });
  });

  test('closing the account needs the password, says when, and can be kept', async ({ page }) => {
    test.setTimeout(120_000);
    account = await signUpNewParent(page, 'close-account');
    await page.goto('/parent/account');
    await page.getByTestId('account-close-open').click({ timeout: 30_000 });

    await page.getByLabel('Your password').fill('not-the-password');
    await page.getByTestId('account-close-confirm').click();
    await expect(page.getByTestId('account-close')).toContainText('incorrect', { timeout: 15_000 });

    await page.getByLabel('Your password').fill(account.password);
    await page.getByTestId('account-close-confirm').click();
    const closing = page.getByTestId('account-closing');
    await expect(closing).toContainText('Your account is closing', { timeout: 15_000 });
    await expect(closing).toContainText('Order and payment records stay');

    // Still closing after a reload: the server keeps it.
    await page.reload();
    await expect(page.getByTestId('account-closing')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('account-keep').click();
    await expect(page.getByTestId('account-close-open')).toBeVisible({ timeout: 15_000 });
  });
});
