import { test, expect } from 'playwright/test';
import { cleanupFunnelAccount, findChildId, grantPrintCredits, SEED, seedCatalog, seedCompleteStory, seedPrintCatalog, seedReadyBook } from './helpers/emulator';
import { createChildViaParentUI, passParentPinGuardIfPresent, signUpNewParent, type ParentAccount } from './helpers/flows';

/**
 * @order — ordering a printed copy (slice 5.6), against the emulator with
 * TEST_MODE on the server (jobs in-process; the print render runs for real on
 * the seeded art; Stripe is the fake gateway).
 *
 *   ready Book → parent Book page: "Looks good", the print size chosen for the
 *   parent, print copies of the pictures made → "Order a printed copy" → format, copies, address →
 *   POST /api/orders (the order's own render; the Book is locked) →
 *   order page: waiting for payment → pay with print credits → paid, being
 *   checked (approval is on by default) → listed on the parent's orders page
 *
 * The card path ends at Stripe's hosted page, so it is covered by the order
 * service tests (fake gateway and webhook); here we only see the button.
 */
const CHILD_NAME = 'Olly Order';

test.describe('order a printed copy @order', () => {
  let account: ParentAccount | undefined;

  test.beforeAll(async () => {
    await seedCatalog();
    await seedPrintCatalog();
  });

  test.afterEach(async () => {
    if (account) {
      await cleanupFunnelAccount({ uid: account.uid });
      account = undefined;
    }
  });

  test('ready book → order → pay with print credits → paid', async ({ page }) => {
    test.setTimeout(180_000);
    account = await signUpNewParent(page, 'order');
    await createChildViaParentUI(page, account, CHILD_NAME);
    const childId = await findChildId(account.uid, CHILD_NAME);
    const { storyId } = await seedCompleteStory({ ownerUid: account.uid, childId });
    const { bookId } = await seedReadyBook({ storyId });
    await grantPrintCredits(account.uid, 2);

    // ── 1. The parent Book page: "Looks good" opens Print; the size that fits is chosen for
    //       the parent (a list only when more than one fits); wait for the print copies ──
    await page.goto(`/parent/books/${bookId}`);
    await passParentPinGuardIfPresent(page, account.pin, page.getByTestId('book-looks-good'));
    await expect(page.getByTestId('book-print')).toHaveCount(0);
    const steps = page.getByTestId('book-steps');
    await expect(steps.locator('[aria-current="step"]')).toContainText('Check it');
    await page.getByTestId('book-looks-good').click();
    await expect(page.getByTestId('book-print')).toBeVisible({ timeout: 30_000 });
    await expect(steps.locator('[aria-current="step"]')).toContainText('Read it together');
    await expect(page.getByTestId('print-unavailable')).toContainText('Choose a size');
    const list = page.getByRole('radiogroup', { name: 'Print template' });
    if (await list.isVisible()) await list.getByRole('radio', { name: new RegExp(SEED.printLayoutName) }).click();
    else await expect(page.getByTestId('print-template-current')).toContainText(SEED.printLayoutName);
    await page.getByTestId('print-template-use').click();
    await expect(page.getByTestId('print-template-state')).toContainText('The pictures for print are ready', { timeout: 60_000 });
    const orderLink = page.getByRole('link', { name: 'Order a printed copy' });
    await expect(orderLink).toBeVisible({ timeout: 30_000 });
    await orderLink.click();

    // ── 2. Format (with its page count and price), copies, address ──
    await page.waitForURL(new RegExp(`/books/${bookId}/order$`));
    const format = page.getByRole('radio', { name: new RegExp(SEED.printLayoutName) });
    await expect(format).toBeVisible({ timeout: 30_000 });
    await expect(format).toContainText('8 pages');
    await expect(format).toContainText('£19.99');
    await format.click();
    await page.getByLabel('Name', { exact: true }).fill('Olly Parent');
    await page.getByLabel('Address', { exact: true }).fill('1 High Street');
    await page.getByLabel('Town or city').fill('London');
    await page.getByLabel('Postcode').fill('SW1A 1AA');
    await expect(page.getByLabel('Email for order updates')).toHaveValue(account.email);
    await expect(page.getByText('Ordering makes this book final')).toBeVisible();
    await page.getByRole('button', { name: 'Place order' }).click();
    await passParentPinGuardIfPresent(page, account.pin, page.getByTestId('order-book-title'));

    // ── 3. The order page: print files made, then waiting for payment ──
    await page.waitForURL(/\/orders\/po_[0-9a-f]+$/, { timeout: 30_000 });
    await expect(page.getByTestId('order-book-title')).toHaveText(`Printed copy of ${SEED.storyTitle}`);
    await expect(page.getByText('Waiting for payment').first()).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole('link', { name: /Pages \(PDF\)/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pay £19.99 by card' })).toBeVisible();

    // ── 4. Pay with print credits → paid, waiting for an admin (approval on) ──
    await page.getByRole('button', { name: /Use 1 print credit \(2 left\)/ }).click();
    await passParentPinGuardIfPresent(page, account.pin, page.getByText('Paid, being checked').first());
    await expect(page.getByText('Paid, being checked').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('button', { name: /Pay .* by card/ })).toHaveCount(0);

    // ── 5. The parent's orders list shows it ──
    await page.goto('/parent/orders');
    await passParentPinGuardIfPresent(page, account.pin, page.getByRole('heading', { name: 'Printed book orders' }));
    const row = page.getByTestId('order-row').first();
    await expect(row).toContainText('1 copy · £19.99', { timeout: 30_000 });
    // The row names the Book it prints.
    await expect(row.getByTestId('order-row-title')).toHaveText(SEED.storyTitle);

    // ── 6. The Books tab: the checked, ordered Book is on Ready, counted on the server ──
    await page.getByTestId('parent-tab-books').click();
    await expect(page.getByTestId('shelf-ready-count')).toHaveText('1', { timeout: 30_000 });
    await expect(page.getByTestId('shelf-toCheck-count')).toHaveText('0');
    await expect(page.getByTestId('shelf-ready').getByTestId('parent-book-row')).toContainText(SEED.storyTitle);
  });
});
