import { test, expect } from 'playwright/test';
import { cleanupFunnelAccount } from './helpers/emulator';
import { createChildViaParentUI, passParentPinGuard, signUpNewParent, type ParentAccount } from './helpers/flows';

/**
 * @hand-over — issue #180: handing the device to a child locks the grown-up pages.
 *
 *   Hand over → the child's pages show the lock, no grown-up chrome → /parent asks for the PIN →
 *   the lock asks too, and closing the PIN box leaves the child where they were →
 *   "See {name}'s app" keeps the PIN's grace window, so the lock goes straight back.
 * Switching to another child needs the PIN too, from Who's reading or by a link.
 */
test.describe('hand-over @hand-over', () => {
  let account: ParentAccount | undefined;

  test.afterEach(async () => {
    if (account) {
      await cleanupFunnelAccount({ uid: account.uid });
      account = undefined;
    }
  });

  test('hand-over ends the PIN grace window; See their app keeps it', async ({ page }) => {
    test.setTimeout(120_000);
    account = await signUpNewParent(page, 'handover');
    await createChildViaParentUI(page, account, 'Ezra Lock');
    const home = page.getByTestId('home-children');
    const lock = page.getByRole('button', { name: 'Grown-ups' });
    const pinPrompt = page.getByRole('dialog').getByText('Enter Parent PIN');

    // ── 1. Hand over: the child's pages have the lock and no grown-up chrome ──
    await page.getByRole('button', { name: 'Hand over to Ezra Lock' }).click();
    await expect(page.getByRole('heading', { name: 'Hi, Ezra Lock!' })).toBeVisible({ timeout: 15_000 });
    await expect(lock).toBeVisible();
    await expect(page.locator('[data-wiz-target="header-user-menu"]')).toHaveCount(0);
    await expect(pinPrompt).toBeHidden();

    // ── 2. The lock asks for the PIN; closing the box keeps the child where they were ──
    await lock.click();
    await expect(pinPrompt).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press('Escape');
    await expect(pinPrompt).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Hi, Ezra Lock!' })).toBeVisible();
    await expect(page).toHaveURL(/\/child\//);

    // ── 3. Typing /parent straight after a hand-over asks for the PIN too ──
    await page.goto('/parent');
    await expect(pinPrompt).toBeVisible({ timeout: 30_000 });
    await passParentPinGuard(page, account.pin);
    await expect(home).toBeVisible({ timeout: 30_000 });

    // ── 4. "See Ezra's app" keeps the grace window: the lock goes straight back ──
    await home.getByText('Ezra Lock').first().click();
    await page.getByTestId('child-see-app').click();
    await expect(page.getByRole('heading', { name: 'Hi, Ezra Lock!' })).toBeVisible({ timeout: 15_000 });
    await lock.click();
    await expect(home).toBeVisible({ timeout: 15_000 });
    await expect(pinPrompt).toBeHidden();
  });

  test('switching to another child needs the PIN, from Who\'s reading or a link', async ({ page }) => {
    test.setTimeout(150_000);
    account = await signUpNewParent(page, 'switch');
    await createChildViaParentUI(page, account, 'Ava Switch');
    await createChildViaParentUI(page, account, 'Ben Switch');
    const home = page.getByTestId('home-children');
    const benHref = await home.getByRole('link', { name: /Ben Switch/ }).first().getAttribute('href');
    const benId = benHref!.split('/').pop()!;
    const pinPrompt = page.getByRole('dialog').getByText('Enter Parent PIN');

    await page.getByRole('button', { name: 'Hand over to Ava Switch' }).click();
    await expect(page.getByRole('heading', { name: 'Hi, Ava Switch!' })).toBeVisible({ timeout: 15_000 });

    // ── A link to the other child's pages asks for the PIN; without it, back to Ava ──
    await page.goto(`/child/${benId}`);
    await expect(page.getByTestId('switch-child-locked')).toBeVisible({ timeout: 30_000 });
    await expect(pinPrompt).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Go back' }).click();
    await expect(page.getByRole('heading', { name: 'Hi, Ava Switch!' })).toBeVisible({ timeout: 15_000 });

    // ── Who's reading: Ava goes straight in; Ben needs the PIN ──
    await page.getByTestId('not-me').click();
    await expect(page.getByRole('heading', { name: /who['’]s reading/i })).toBeVisible({ timeout: 15_000 });
    await page.getByTestId('whos-reading-child').filter({ hasText: 'Ben Switch' }).click();
    await expect(pinPrompt).toBeVisible({ timeout: 10_000 });
    await passParentPinGuard(page, account.pin);
    await expect(page.getByRole('heading', { name: 'Hi, Ben Switch!' })).toBeVisible({ timeout: 15_000 });
  });
});
