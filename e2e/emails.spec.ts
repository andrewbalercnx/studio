import { test, expect } from 'playwright/test';
import { cleanupFunnelAccount, emulatorFirestore } from './helpers/emulator';
import { passParentPinGuardIfPresent, signUpNewParent, type ParentAccount } from './helpers/flows';

/**
 * @emails — the parent's email switches (PR 7 of the parent journey), against the emulator.
 *
 *   Account → "PIN, addresses and emails" → Emails: asks on, the daily books email and the weekly
 *   summary off → turn the weekly summary on → it is stored and still on after a reload
 */
test.describe('email switches @emails', () => {
  let account: ParentAccount | undefined;

  test.afterEach(async () => {
    if (account) {
      await cleanupFunnelAccount({ uid: account.uid });
      account = undefined;
    }
  });

  test('daily and weekly emails start off and turn on from Account', async ({ page }) => {
    test.setTimeout(120_000);
    account = await signUpNewParent(page, 'emails');
    await page.goto('/parent/settings');
    const switches = page.getByTestId('email-switches');
    await passParentPinGuardIfPresent(page, account.pin, switches);

    const asks = page.getByTestId('email-switch-asks');
    const daily = page.getByTestId('email-switch-dailyBooks');
    const weekly = page.getByTestId('email-switch-weeklySummary');
    await expect(asks).toBeEnabled({ timeout: 30_000 });
    await expect(asks).toHaveAttribute('aria-checked', 'true');
    await expect(daily).toHaveAttribute('aria-checked', 'false');
    await expect(weekly).toHaveAttribute('aria-checked', 'false');

    await weekly.click();
    await expect(weekly).toHaveAttribute('aria-checked', 'true');
    await expect
      .poll(async () => (await emulatorFirestore().collection('users').doc(account!.uid).get()).data()?.emailPrefs)
      .toEqual({ asks: true, dailyBooks: false, weeklySummary: true });

    await page.reload();
    await passParentPinGuardIfPresent(page, account.pin, switches);
    await expect(page.getByTestId('email-switch-weeklySummary')).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 });
  });
});
