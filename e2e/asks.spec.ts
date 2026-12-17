import { test, expect } from 'playwright/test';
import { FieldValue } from 'firebase-admin/firestore';
import { cleanupFunnelAccount, emulatorFirestore, findChildId, SEED, seedCatalog } from './helpers/emulator';
import { createChildViaParentUI, lockKidsModeToChild, passParentPinGuardIfPresent, signUpNewParent, type ParentAccount } from './helpers/flows';

/**
 * @asks — "Ask a grown-up" (PR 6 of the parent journey), against the emulator.
 *
 *   the family's stories are used up → the child picks a mode → "No stories left for now" with
 *   "Ask a grown-up" (no price, no link to buy) → asked → the parent home shows the ask under
 *   "Waiting for you" → "Not now" clears it
 */
const CHILD_NAME = 'Abi Ask';

test.describe('ask a grown-up @asks', () => {
  let account: ParentAccount | undefined;

  test.beforeAll(async () => {
    await seedCatalog();
  });

  test.afterEach(async () => {
    if (account) {
      await cleanupFunnelAccount({ uid: account.uid });
      await emulatorFirestore().collection('asks').where('ownerUid', '==', account.uid).get().then((s) => Promise.all(s.docs.map((d) => d.ref.delete())));
      account = undefined;
    }
  });

  test('out of stories → ask → parent sees it → not now', async ({ page }) => {
    test.setTimeout(150_000);
    account = await signUpNewParent(page, 'asks');
    await createChildViaParentUI(page, account, CHILD_NAME);
    const childId = await findChildId(account.uid, CHILD_NAME);
    // The free plan's stories, all used.
    const lot = {
      id: 'free:e2e:story_allowance', component: 'story_allowance', scope: 'family', childId: null,
      quantity: 1, spent: 1, source: 'free', sourceRef: 'e2e', validFrom: new Date(0), validTo: null, endedAt: null,
    };
    await emulatorFirestore().collection('entitlementLedgers').doc(account.uid).set({ lots: FieldValue.arrayUnion(lot) }, { merge: true });

    // ── 1. The child runs out and asks ──
    await lockKidsModeToChild(page, CHILD_NAME);
    await page.getByText('Create New Story').click();
    const wizardCard = page.getByTestId('mode-card').filter({ hasText: SEED.generatorName });
    await expect(wizardCard).toBeVisible({ timeout: 30_000 });
    await wizardCard.click();
    await expect(page.getByText('No stories left for now')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('link', { name: /get more/i })).toHaveCount(0);
    await page.getByTestId('ask-grown-up').click();
    await expect(page.getByTestId('ask-grown-up-said')).toHaveText('We told your grown-up. They will look soon!');
    const ask = await emulatorFirestore().collection('asks').doc(`${account.uid}_${childId}_stories`).get();
    expect(ask.data()?.status).toBe('open');

    // ── 2. The parent sees it on the home and says "Not now" ──
    await page.context().clearCookies({ name: 'storypic.persona' });
    await page.goto('/parent');
    await passParentPinGuardIfPresent(page, account.pin, page.getByTestId('home-ask'));
    await expect(page.getByTestId('home-ask')).toContainText(`${CHILD_NAME} has used all the stories on your plan and asked for more.`);
    await page.getByTestId('home-ask-not-now').click();
    await expect(page.getByTestId('home-ask')).toHaveCount(0, { timeout: 30_000 });
    expect((await emulatorFirestore().collection('asks').doc(`${account.uid}_${childId}_stories`).get()).data()?.status).toBe('declined');
  });
});
