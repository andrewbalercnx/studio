import { test, expect } from 'playwright/test';
import { cleanupFunnelAccount, emulatorFirestore } from './helpers/emulator';
import { passParentPinGuardIfPresent, signUpNewParent, type ParentAccount } from './helpers/flows';

/**
 * @personal-styles — Sprint 2 of docs/sprints/personal-styles/PLAN.md, with the
 * `personal_styles` flag on (scripts/start-e2e-server.mjs).
 *
 *   name a style → "I found it online" is explained and cannot be uploaded →
 *   a picture with an answer and the ticked statement is stored privately with
 *   both → it shows through the owner-only route → delete removes the style
 */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI6QAAAABJRU5ErkJggg==', 'base64');

test.describe('personal picture styles @personal-styles', () => {
  let account: ParentAccount | undefined;

  test.afterEach(async () => {
    if (account) {
      await cleanupFunnelAccount({ uid: account.uid });
      account = undefined;
    }
  });

  test('a parent makes a style from their own picture, then deletes it', async ({ page }) => {
    test.setTimeout(120_000);
    account = await signUpNewParent(page, 'styles');

    await page.goto('/parent/styles');
    const heading = page.getByRole('heading', { name: 'Your picture styles' });
    await passParentPinGuardIfPresent(page, account.pin, heading);
    await expect(page.getByRole('link', { name: 'Picture Styles' })).toBeVisible();
    await expect(page.getByText('You have 0 of 3 styles.')).toBeVisible();

    // ── 1. Start a style ──
    await page.getByPlaceholder('Name it, e.g. Our crayon drawings').fill('Our crayons');
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.getByText('0 of 5 pictures')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('You have 1 of 3 styles.')).toBeVisible();

    // ── 2. "I found it online" is explained and blocks the upload ──
    await page.locator('input[type="file"]').setInputFiles({ name: 'drawing.png', mimeType: 'image/png', buffer: PNG });
    await page.getByLabel('I found it online').check();
    await expect(page.getByText("We can't use pictures found online")).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add picture' })).toBeDisabled();

    // ── 3. An answer and the ticked statement: stored with both ──
    await page.getByLabel('I made it myself').check();
    await expect(page.getByRole('button', { name: 'Add picture' })).toBeDisabled();
    await page.getByLabel(/I confirm this picture is mine to use like this/).check();
    await page.getByRole('button', { name: 'Add picture' }).click();
    await expect(page.getByText('1 of 5 pictures')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('img', { name: 'I made it myself' })).toBeVisible({ timeout: 15_000 });

    const styles = await emulatorFirestore().collection('personalStyles').where('ownerUid', '==', account.uid).get();
    expect(styles.size).toBe(1);
    const image = styles.docs[0].data().images[0];
    expect(image.url).toMatch(/^gs:\/\//);
    expect(image.source.licence).toBe('own-work');
    expect(image.attestation).toMatchObject({ origin: 'made-it', uid: account.uid, textVersion: 'ps-attest-v0-draft' });

    // ── 4. Delete: gone from the page, the rights record kept without the file ──
    await page.getByRole('button', { name: 'Delete Our crayons' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText('You have 0 of 3 styles.')).toBeVisible({ timeout: 15_000 });
    const after = (await emulatorFirestore().collection('personalStyles').doc(styles.docs[0].id).get()).data();
    expect(after?.status).toBe('deleted');
    expect(after?.images[0]).toMatchObject({ url: null, attestation: { origin: 'made-it' } });
  });
});
