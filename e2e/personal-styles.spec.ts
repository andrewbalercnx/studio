import { test, expect } from 'playwright/test';
import { SEED, WIZARD_FIXTURE, cleanupAdminUser, cleanupFunnelAccount, createAdminUser, emulatorFirestore, seedCatalog } from './helpers/emulator';
import { createChildViaParentUI, openChildAppAs, passParentPinGuardIfPresent, signUpNewParent, type ParentAccount } from './helpers/flows';

/**
 * @personal-styles — Sprints 2 to 4 of docs/sprints/personal-styles/PLAN.md,
 * with the `personal_styles` flag on (scripts/start-e2e-server.mjs).
 *
 *   name a style → "I found it online" is explained and cannot be uploaded →
 *   a picture with an answer and the ticked statement is stored privately with
 *   both → it shows through the owner-only route → submit: checked, described
 *   and a sample drawn (TEST_MODE passes every check) → ready → delete removes
 *   the style and its files
 */
/** Make a style from one picture and send it for checking (TEST_MODE passes it), waiting until it is ready. */
async function makeReadyStyle(page: import('playwright/test').Page, name: string) {
  await page.getByPlaceholder('Name it, e.g. Our crayon drawings').fill(name);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('0 of 5 pictures')).toBeVisible({ timeout: 15_000 });
  await page.locator('input[type="file"]').setInputFiles({ name: 'drawing.png', mimeType: 'image/png', buffer: PNG });
  await page.getByLabel('I made it myself').check();
  await page.getByLabel(/I confirm this picture is mine to use like this/).check();
  await page.getByRole('button', { name: 'Add picture' }).click();
  await expect(page.getByText('1 of 5 pictures')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Check and make the style' }).click();
  await expect(page.getByText('Ready', { exact: true })).toBeVisible({ timeout: 60_000 });
}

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
    await page.locator('[data-wiz-target="header-user-menu"]').click();
    await expect(page.getByRole('menuitem', { name: 'Your own picture styles' })).toBeVisible();
    await page.keyboard.press('Escape');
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
    expect(image.attestation).toMatchObject({ origin: 'made-it', uid: account.uid, textVersion: 'ps-attest-v1' });

    // ── 4. Submit: checked, described, sample drawn, ready ──
    await page.getByRole('button', { name: 'Check and make the style' }).click();
    await expect(page.getByText('Ready', { exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('img', { name: 'A sample picture in Our crayons' })).toBeVisible({ timeout: 15_000 });
    const ready = (await emulatorFirestore().collection('personalStyles').doc(styles.docs[0].id).get()).data();
    expect(ready).toMatchObject({ status: 'ready', submission: 1 });
    expect(ready?.images[0].check.verdict).toBe('pass');
    expect(ready?.stylePrompt).toEqual(expect.any(String));
    expect(ready?.sampleImageUrl).toMatch(/^gs:\/\//);

    // ── 5. Delete: gone from the page, the rights record kept without the files ──
    await page.getByRole('button', { name: 'Delete Our crayons' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText('You have 0 of 3 styles.')).toBeVisible({ timeout: 15_000 });
    const after = (await emulatorFirestore().collection('personalStyles').doc(styles.docs[0].id).get()).data();
    expect(after?.status).toBe('deleted');
    expect(after?.images[0]).toMatchObject({ url: null, attestation: { origin: 'made-it' } });
    expect(after?.sampleStoragePath).toBeNull();
  });

  test('a child chooses the family style under "Made by your family" and a book is made in it', async ({ page }) => {
    test.setTimeout(300_000);
    await seedCatalog();
    account = await signUpNewParent(page, 'stylebook');
    const childName = 'Robin Test';
    await createChildViaParentUI(page, account, childName);

    // ── 1. The parent makes a ready style; the Account menu leads back to the list ──
    await page.goto('/parent/styles');
    await passParentPinGuardIfPresent(page, account.pin, page.getByRole('heading', { name: 'Your picture styles' }));
    await makeReadyStyle(page, 'Robin crayons');
    await page.goto('/parent');
    await passParentPinGuardIfPresent(page, account.pin, page.getByTestId('parent-home'));
    await page.locator('[data-wiz-target="header-user-menu"]').click();
    await page.getByRole('menuitem', { name: 'Your own picture styles' }).click();
    await page.waitForURL(/\/parent\/styles$/, { timeout: 15_000 });
    await expect(page.getByText('Robin crayons')).toBeVisible({ timeout: 15_000 });

    // ── 2. The child app: play the wizard to a finished story ──
    await openChildAppAs(page, childName);
    await page.getByTestId('home-new-story').click();
    await page.getByTestId('mode-card').filter({ hasText: SEED.generatorName }).click();
    await page.waitForURL(/\/child\/[^/]+\/create\/st_[0-9a-f]+$/, { timeout: 30_000 });
    for (let q = 0; q < WIZARD_FIXTURE.questions.length; q++) {
      await expect(page.getByTestId('story-prompt')).toHaveText(WIZARD_FIXTURE.questions[q], { timeout: 30_000 });
      // Spoken choices are off (the default): one tap chooses.
      await page.getByTestId('story-option').first().click();
    }

    // ── 3. The chooser: family style first, under its own heading; the curated ones after ──
    await expect(page.getByRole('heading', { name: 'Choose Your Book Type' })).toBeVisible({ timeout: 60_000 });
    await page.getByText(SEED.outputTypeLabel).click();
    await expect(page.getByRole('heading', { name: 'Made by your family' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'More art styles' })).toBeVisible();
    await expect(page.getByText(SEED.imageStyleTitle)).toBeVisible();
    await expect(page.getByRole('img', { name: 'Robin crayons' })).toBeVisible({ timeout: 15_000 });
    await page.getByText('Robin crayons').click();
    await page.getByTestId('book-make').click();

    // ── 4. The Book is made in the family style ──
    await page.waitForURL(/\/child\/[^/]+\/book\/bk_[0-9a-f]+$/, { timeout: 30_000 });
    await expect(page.getByTestId('book-reader')).toBeVisible({ timeout: 90_000 });
    const bookId = page.url().split('/').pop()!;
    const book = (await emulatorFirestore().collection('books').doc(bookId).get()).data();
    expect(book?.styleId).toMatch(/^ps_/);

    // ── 5. The parent sees the book listed under the style, linking to it ──
    await page.goto('/parent/styles');
    await passParentPinGuardIfPresent(page, account.pin, page.getByRole('heading', { name: 'Your picture styles' }));
    await expect(page.getByText('1 book made in this style')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('link', { name: `${WIZARD_FIXTURE.title(childName)} →`, exact: true })).toHaveAttribute('href', `/parent/books/${bookId}`);
  });

  test('a takedown report leads to a pause the family sees, then removal deletes the files', async ({ page, browser }) => {
    test.setTimeout(180_000);
    account = await signUpNewParent(page, 'takedown');
    await page.goto('/parent/styles');
    await passParentPinGuardIfPresent(page, account.pin, page.getByRole('heading', { name: 'Your picture styles' }));
    await makeReadyStyle(page, 'Sunny copy');
    const db = emulatorFirestore();
    const styleSnap = await db.collection('personalStyles').where('ownerUid', '==', account.uid).get();
    const styleId = styleSnap.docs[0].id;

    // ── 1. A rights holder reports it, signed out ──
    const reporterEmail = `e2e-reporter-${Date.now()}@example.com`;
    const visitor = await browser.newContext();
    const reporter = await visitor.newPage();
    await reporter.goto('/report-content');
    await reporter.getByLabel('Your name').fill('Rights Co');
    await reporter.getByLabel('Email we can reply to').fill(reporterEmail);
    await reporter.getByLabel('The work you own').fill('Our character Sunny Bear, drawn since 2001.');
    await reporter.getByLabel('Why you think it has been used on Storypic').fill(`A book made in style ${styleId}`);
    await reporter.getByLabel(/I own the rights to this work/).check();
    await reporter.getByRole('button', { name: 'Send report' }).click();
    await expect(reporter.getByText('Thank you, we have your report')).toBeVisible({ timeout: 15_000 });
    await visitor.close();
    const reportSnap = await db.collection('contentReports').where('email', '==', reporterEmail).get();
    expect(reportSnap.size).toBe(1);
    const reportId = reportSnap.docs[0].id;

    // ── 2. An admin finds the style from the report and pauses it ──
    const admin = await createAdminUser('takedown', 'e2e-admin-Passw0rd!');
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    try {
      await adminPage.goto('/login');
      await adminPage.getByLabel('Email').fill(admin.email);
      await adminPage.getByLabel('Password').fill('e2e-admin-Passw0rd!');
      await adminPage.getByRole('button', { name: 'Sign In' }).click();
      await adminPage.waitForURL(/\/admin/, { timeout: 30_000 });
      await adminPage.goto('/admin/personal-styles');
      const report = adminPage.getByTestId('content-report').filter({ hasText: reporterEmail });
      await expect(report).toBeVisible({ timeout: 30_000 });
      await report.getByRole('button', { name: 'Act on this report' }).click();
      await adminPage.getByPlaceholder(/Book id/).fill(styleId);
      await adminPage.getByRole('button', { name: 'Find' }).click();
      const card = adminPage.getByTestId('moderation-style').filter({ hasText: styleId });
      await expect(card).toBeVisible({ timeout: 15_000 });
      await card.getByPlaceholder(/Why/).fill('Claim looks credible');
      await card.getByRole('button', { name: /Pause \(report\)/ }).click();
      await expect(card.getByText('Paused', { exact: true })).toBeVisible({ timeout: 15_000 });
      await expect.poll(async () => (await db.collection('personalStyles').doc(styleId).get()).data()?.status).toBe('suspended');
      const paused = (await db.collection('personalStyles').doc(styleId).get()).data()!;
      expect(paused.audit).toEqual([expect.objectContaining({ action: 'suspend', role: 'admin', by: admin.uid, reportId, reason: 'Claim looks credible' })]);
      expect((await db.collection('contentReports').doc(reportId).get()).data()?.styleIds).toEqual([styleId]);

      // ── 3. The family sees the pause and why ──
      await page.goto('/parent/styles');
      await passParentPinGuardIfPresent(page, account.pin, page.getByRole('heading', { name: 'Your picture styles' }));
      await expect(page.getByText('Paused', { exact: true })).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText(/may belong to them/)).toBeVisible();

      // ── 4. The admin removes it (files gone, rights record kept) and closes the report ──
      await card.getByRole('button', { name: /Remove/ }).click();
      await expect(card.getByText('Deleted', { exact: true })).toBeVisible({ timeout: 15_000 });
      await expect(card.getByText('File deleted')).toBeVisible();
      const removed = (await db.collection('personalStyles').doc(styleId).get()).data()!;
      expect(removed.status).toBe('deleted');
      expect(removed.images[0]).toMatchObject({ storagePath: null, url: null, attestation: expect.objectContaining({ origin: 'made-it' }) });
      await report.getByPlaceholder(/What was decided/).fill('Style removed; reporter told');
      await report.getByRole('button', { name: 'Close report' }).click();
      await expect(report.getByText(/Closed .* Style removed; reporter told/)).toBeVisible({ timeout: 15_000 });
    } finally {
      await adminContext.close();
      await db.collection('contentReports').doc(reportId).delete();
      await cleanupAdminUser(admin.uid, '__none__');
    }
  });
});
