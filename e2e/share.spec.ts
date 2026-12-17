import { test, expect } from 'playwright/test';
import { cleanupFunnelAccount, findChildId, seedCatalog, seedCompleteStory, seedReadyBook } from './helpers/emulator';
import { createChildViaParentUI, passParentPinGuardIfPresent, signUpNewParent, type ParentAccount } from './helpers/flows';

/**
 * @share — the parent checks a finished Book and shares it (PR 5 of the parent journey), against
 * the emulator with TEST_MODE on the server (the narrate job runs in-process).
 *
 *   ready Book → parent Book page: "Ready to check" → change the words on page 1 →
 *   "Looks good" → "Share with a link" → the link opens the Book for someone not signed in →
 *   "Turn off link" → the link says the book isn't shared any more
 */
const CHILD_NAME = 'Sasha Share';

test.describe('check and share a book @share', () => {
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

  test('ready book → change words → looks good → share → turn off', async ({ page, browser }) => {
    test.setTimeout(150_000);
    account = await signUpNewParent(page, 'share');
    await createChildViaParentUI(page, account, CHILD_NAME);
    const childId = await findChildId(account.uid, CHILD_NAME);
    const { storyId } = await seedCompleteStory({ ownerUid: account.uid, childId });
    const { bookId } = await seedReadyBook({ storyId });

    // ── 1. Ready to check; no Share yet ──
    await page.goto(`/parent/books/${bookId}`);
    await passParentPinGuardIfPresent(page, account.pin, page.getByTestId('book-ready-to-check'));
    await expect(page.getByTestId('book-ready-to-check')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('book-share')).toHaveCount(0);

    // ── 2. Change the words on the first story page ──
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByTestId('book-page-text')).toHaveText('Once upon a test.');
    await page.getByTestId('book-words-edit').click();
    await page.getByTestId('book-words-input').fill('Once upon a brand new test.');
    await page.getByTestId('book-words-save').click();
    await passParentPinGuardIfPresent(page, account.pin, page.getByTestId('book-page-text'));
    if (await page.getByTestId('book-words-save').isVisible()) await page.getByTestId('book-words-save').click();
    await expect(page.getByTestId('book-page-text')).toHaveText('Once upon a brand new test.', { timeout: 30_000 });

    // ── 3. Looks good → Share ──
    await page.getByTestId('book-looks-good').click();
    await expect(page.getByTestId('book-checked')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('book-share').click();
    const linkBox = page.getByTestId('book-share-link');
    await expect(linkBox).toHaveValue(/\/share\/[A-Za-z0-9_-]{16,}$/, { timeout: 30_000 });
    const link = await linkBox.inputValue();

    // ── 4. Someone with the link, not signed in, reads the Book with the new words ──
    const visitor = await browser.newContext();
    const reader = await visitor.newPage();
    await reader.goto(link);
    await expect(reader.getByTestId('shared-book')).toBeVisible({ timeout: 30_000 });
    await reader.getByRole('button', { name: 'Next page' }).click();
    await expect(reader.getByTestId('book-page-text')).toHaveText('Once upon a brand new test.');
    await expect(reader.getByTestId('book-words-edit')).toHaveCount(0);

    // ── 5. Turn the link off: it stops working ──
    await page.getByTestId('book-share-off').click();
    await expect(page.getByTestId('book-share')).toBeVisible({ timeout: 30_000 });
    await reader.goto(link);
    await expect(reader.getByTestId('share-missing')).toBeVisible({ timeout: 30_000 });
    await visitor.close();
  });
});
