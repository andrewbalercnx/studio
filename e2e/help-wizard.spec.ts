import { test, expect } from 'playwright/test';
import { FieldValue } from 'firebase-admin/firestore';
import { cleanupFunnelAccount, emulatorFirestore } from './helpers/emulator';
import { signUpNewParent, type ParentAccount } from './helpers/flows';

/**
 * @help-wizard — a tour step whose route has been withdrawn.
 *
 * Next's client router answers a 404 with a full page load. The wizard used to push the step's
 * route again after every load (its state survives in sessionStorage), so the tab reloaded
 * until it was closed. Now the 404 page reports itself, the step says it could not be opened,
 * and the person can skip it or end the tour.
 */
const WIZARD_ID = 'e2e-withdrawn-route';
const MISSING_ROUTE = '/e2e-withdrawn-page';

test.describe('help wizard @help-wizard', () => {
  let account: ParentAccount | undefined;

  test.beforeAll(async () => {
    await emulatorFirestore()
      .collection('helpWizards')
      .doc(WIZARD_ID)
      .set({
        id: WIZARD_ID,
        title: 'E2E withdrawn route',
        status: 'draft',
        role: 'parent',
        order: 99,
        pages: [
          { title: 'Start here', description: 'The first step.', route: '/' },
          { title: 'Gone page', description: 'This page was withdrawn.', route: MISSING_ROUTE },
          { title: 'Last step', description: 'Back on a real page.', route: '/' },
        ],
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
  });

  test.afterEach(async () => {
    if (account) {
      await cleanupFunnelAccount({ uid: account.uid });
      account = undefined;
    }
  });

  test('a step on a missing page can be skipped, without a reload loop', async ({ page }) => {
    test.setTimeout(90_000);
    account = await signUpNewParent(page, 'wizard404');

    // Start the tour as the help menu would, from the home page.
    await page.evaluate(
      (id) => sessionStorage.setItem('activeWizard', JSON.stringify({ id, step: 0, returnUrl: '/' })),
      WIZARD_ID,
    );
    await page.reload();
    const tour = page.getByRole('dialog').filter({ hasText: 'Start here' });
    await expect(tour).toBeVisible({ timeout: 30_000 });

    let loads = 0;
    page.on('load', () => {
      loads += 1;
    });

    await tour.getByRole('button', { name: 'Next' }).click();

    const gone = page.getByRole('dialog').filter({ hasText: 'could not be opened' });
    await expect(gone).toBeVisible({ timeout: 30_000 });
    await expect(page).toHaveURL(new RegExp(`${MISSING_ROUTE}$`));
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();

    // The old code reloaded again and again from here on: no further load may come.
    expect(loads).toBeLessThanOrEqual(1);
    const reloadedAgain = await page.waitForEvent('load', { timeout: 5_000 }).then(
      () => true,
      () => false,
    );
    expect(reloadedAgain).toBe(false);

    // Skip the step: the tour moves on to a real page.
    await gone.getByRole('button', { name: 'Skip step' }).click();
    const last = page.getByRole('dialog').filter({ hasText: 'Last step' });
    await expect(last).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('heading', { name: /who['’]s reading/i })).toBeVisible({ timeout: 30_000 });

    // Back to the missing step, then end the tour: it returns to where the tour started.
    await last.getByRole('button', { name: 'Previous' }).click();
    await expect(gone).toBeVisible({ timeout: 30_000 });
    await gone.getByRole('button', { name: 'End Tour' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page).not.toHaveURL(new RegExp(`${MISSING_ROUTE}$`));
  });
});
