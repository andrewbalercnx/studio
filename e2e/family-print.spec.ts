import { test, expect } from 'playwright/test';
import {
  grantPrintCredits,
  seedPrintCatalog,
  SEED,
  WIZARD_FIXTURE,
  cleanupFunnelAccount,
  seedCatalog,
} from './helpers/emulator';
import { pickBirthday, passParentPinGuardIfPresent, signUpNewParent, type ParentAccount } from './helpers/flows';

// One demo family, one book, from signup to the operator approval boundary.
// The browser-only flag override never changes rollout eligibility.
const CHILD_NAME = 'Ellie Test';
const STORY_TITLE = WIZARD_FIXTURE.title(CHILD_NAME);

test.describe('new family to print @family-print', () => {
  test.beforeAll(async ({ baseURL }) => {
    expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
    expect(process.env.E2E_FIREBASE_PROJECT_ID || 'demo-storypic-e2e').toMatch(/^demo-/);
    await seedCatalog();
    await seedPrintCatalog();
  });

  let account: ParentAccount | undefined;

  test.afterEach(async () => {
    if (account) {
      await cleanupFunnelAccount({ uid: account.uid });
      account = undefined;
    }
  });

  test('two children, first story, reader, print proof and credit checkout', async ({ page }, info) => {
    test.setTimeout(240_000);

    const shot = async (name: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(1);
      if (process.env.JOURNEY_SCREENSHOTS)
        await page.screenshot({ path: info.outputPath(name + '.jpg'), fullPage: true, animations: 'disabled' });
    };
    await page.route('**/api/flags*', async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      if (body.authenticated) body.flags.storypic_phase0 = true;
      await route.fulfill({ response: res, json: body });
    });
    await page.goto('/signup');
    await expect(page.getByText('Create an Account', { exact: true })).toBeVisible();
    await shot('01-signup');
    account = await signUpNewParent(page, 'funnel');
    await expect(page).toHaveURL(/\/parent\/setup$/);

    const PNG = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAHgAAAB4CAIAAAC2BqGFAAAACXBIWXMAAAPoAAAD6AG1e1JrAAABmElEQVR4nO3UUY0DARTDwNJYrKVhwCXQ316eTiMFgeX49byz5/cQXig/f6Ia0AHdf3obowO6uYaMbg5OOro5jQ7o5hoyujk46ejmNDqgm2vI6ObgpKOb0+iAbq4ho5uDk45uTqMDurmGjG4OTjq6OY0O6OYaMro5OOno5jQ6oJtryOjm4KSjm9PogG6uIaObg5OObk6jA7q5hoxuDk46ujmNDujmGjK6OTjp6OY0OqCba8jo5uCko5vT6IBuriGjm4OTjm5OowO6uYaMbg5OOro5jQ7o5hoyujk46ejmNDqgm2vI6ObgpKOb0+iAbq4ho5uDk45uTqMDurmGjG4OTjq6OY0O6OYaMro5OOno5jQ6oJtryOjm4KSjm9PogG6uIaObg5OObk6jA7q5hoxuDk46ujmNDujmGjK6OTjp6OY0OqCba8jo5uCko5vT6IBuriGjm4OTjm5OowO6uYaMbg5OOro5jQ7o5hoyujk46ejmNDqgm2vI6ObgpKOb0+iAbq4ho5uDk45uTqMDurmGjG4OTjqaM/26DzuGDdATD0E7AAAAAElFTkSuQmCC',
      'base64',
    );
    const btn = (name: string) => page.getByRole('button', { name, exact: true });
    const next = () => btn('Next').click();
    await page.getByLabel('Their name').fill(CHILD_NAME);
    await pickBirthday(page, 'May', String(new Date().getFullYear() - 5));
    await shot('02-child');
    await next();
    await page
      .getByTestId('setup-photo-input')
      .setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: PNG });
    await btn('Next').waitFor();
    await expect
      .poll(() => page.getByAltText('Photo 1').evaluate((el) => (el as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);
    await shot('03-photo');
    await next();
    await page.getByTestId('about-box').fill('Loves blue boats and the seaside.');
    await page.getByTestId('likes-picker').getByRole('button').first().click();
    await shot('04-interests');
    await next();
    const form = page.getByTestId('friend-form');
    for (const [type, name] of [
      ['A friend', 'Jo'],
      ['Family', 'Gran Pat'],
      ['A pet', 'Biscuit'],
    ]) {
      await form.getByRole('radio', { name: new RegExp(type) }).click();
      await form.getByLabel('Name', { exact: true }).fill(name);
      if (type === 'Family') {
        await form.getByRole('radio', { name: 'Grandma' }).click();
        await form
          .getByLabel('A photo (optional)')
          .setInputFiles({ name: 'gran.png', mimeType: 'image/png', buffer: PNG });
        await form.getByTestId('photo-consent').click();
        await shot('05-family');
      }
      await form.getByRole('button', { name: /Add to/ }).click();
      await page.getByTestId('setup-friends').getByText(name, { exact: true }).waitFor();
    }
    await shot('06-friends');
    await next();
    await page.getByLabel('Narrator', { exact: true }).click();
    await page.getByRole('option').nth(1).click();
    await page.getByTestId('setup-spoken-turns').click();
    const level = page.getByLabel('Reading level', { exact: true });
    await expect(level).toHaveValue('');
    await level.selectOption('growing');
    await expect(page.locator('.reading-choice [aria-live]').filter({ hasText: /fox follows a bright moon/ })).toBeVisible();
    await shot('07-reading');
    await next();
    await page.getByTestId('setup-hand-over').waitFor();
    await shot('08-ready');
    await btn('Add another child').click();
    await page.getByLabel('Their name').fill('Avery');
    await pickBirthday(page, 'April', String(new Date().getFullYear() - 8));
    await next();
    for (let i = 0; i < 4; i++) await btn('Skip').click();
    await page.getByTestId('setup-hand-over').waitFor();
    await shot('09-second');
    await btn('See all children').click();
    await page.locator('a[href^="/parent/children/"]').filter({ hasText: CHILD_NAME }).first().click();
    await expect(level).toHaveValue('growing');
    const profileUrl = page.url().split('#')[0];
    const shortcuts = page.getByRole('navigation', { name: 'Profile shortcuts' });
    await expect(shortcuts.getByRole('link')).toHaveCount(6);
    await shortcuts.getByText('Reading level & voice').click();
    await expect(level).toBeInViewport();
    const compare = page.getByText('Compare reading levels');
    await compare.click();
    await expect(page.locator('.reading-choice dd')).toHaveCount(5);
    await expect(page.locator('.reading-choice dd').last()).toBeVisible();
    await expect(level).toHaveValue('growing');
    await shot('09-settings');
    await compare.click();
    await level.selectOption('');
    await expect(level).toBeEnabled();
    await page.reload();
    await expect(level).toHaveValue('');
    await level.selectOption('growing');
    await expect(level).toBeEnabled();
    await expect(level).toHaveValue('growing');
    await page.getByTestId('parent-tab-home').click();
    await btn('Hand over to ' + CHILD_NAME).click();
    await page.getByTestId('home-new-story').waitFor();
    await shot('10-home');
    await page.getByTestId('home-new-story').click();
    await expect(page.getByRole('heading', { name: 'How shall we start?' })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByTestId('mode-card').filter({ hasText: SEED.secondGeneratorName })).toBeVisible();
    const wizardCard = page.getByTestId('mode-card').filter({ hasText: SEED.generatorName });
    await expect(wizardCard).toBeVisible();
    await page.getByText('Help me choose').click();
    await expect(page.locator('details[open]')).toContainText(SEED.generatorName);
    await page.getByText('Help me choose').click();
    await shot('11-modes');
    await wizardCard.click();

    await page.waitForURL(/\/child\/[^/]+\/create\/st_[0-9a-f]+$/, { timeout: 30_000 });
    for (let q = 0; q < WIZARD_FIXTURE.questions.length; q++) {
      await expect(page.getByTestId('story-prompt')).toHaveText(WIZARD_FIXTURE.questions[q], { timeout: 30_000 });
      await expect(page.getByTestId('story-progress')).toHaveText(
        `Step ${q + 1} of ${WIZARD_FIXTURE.questions.length}`,
      );
      const options = page.getByTestId('story-option');
      await expect(options).toHaveCount(3);
      // The options are rendered with names, never cast tokens.
      await expect(options.nth(1)).toContainText(CHILD_NAME);
      // Spoken story choices are on (turned on above), so the turn is read aloud: the first tap reads a card and
      // lifts it, and "This one!" chooses it. Two taps, so nothing is chosen by accident.
      if (q === 0) await expect(page.getByTestId('story-hear-prompt')).toBeVisible();
      if (!q) await shot('12-choice');
      await options.first().click();
      await expect(options.first()).toHaveAttribute('aria-pressed', 'true');
      await page.getByTestId('story-option-choose').click();
    }

    if (
      await page
        .getByTestId('story-ending')
        .or(page.getByText('Choose Your Book Type'))
        .first()
        .waitFor({ timeout: 60000 })
        .then(() => page.getByTestId('story-ending').isVisible())
    ) {
      await expect(page.getByTestId('story-ending')).toContainText(STORY_TITLE);
      await shot('12-ending');
      await btn('My choices').click();
      const recap = page.getByTestId('choice-recap');
      for (const [i, question] of WIZARD_FIXTURE.questions.entries()) {
        await expect(recap).toContainText(question);
        await expect(recap).toContainText(CHILD_NAME);
        await expect(btn('Read to me')).toBeVisible();
        if (!i) await shot('12-recap');
        if (i < WIZARD_FIXTURE.questions.length - 1) await btn('Next').click();
      }
      await btn('Make my book').click();
    }
    await expect(page.getByRole('heading', { name: 'Choose Your Book Type' })).toBeVisible({
      timeout: 60_000,
    });

    await shot('13-format');
    await page.getByText(SEED.outputTypeLabel).click();

    await expect(page.getByRole('heading', { name: 'Pick Your Art Style' })).toBeVisible();
    // A tap only picks the look; nothing is made (or spent) until "Make my book!".
    await page.getByText(SEED.imageStyleTitle).click();
    await expect(page.getByTestId('book-style').filter({ hasText: SEED.imageStyleTitle })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page).toHaveURL(/\/create-book\/st_[0-9a-f]+$/);
    await shot('14-style');
    await page.getByTestId('book-make').click();

    await page.waitForURL(/\/child\/[^/]+\/book\/bk_[0-9a-f]+$/, { timeout: 30_000 });

    // The page only watches books/{id} and the Manuscript. With TEST_MODE
    // fixtures the jobs finish in seconds and the reader replaces the
    // progress view once the server sets the Book to `ready`.
    const reader = page.getByTestId('book-reader');
    await reader.or(btn('Open my book')).first().waitFor({ timeout: 90000 });
    if (await btn('Open my book').isVisible()) await btn('Open my book').click();
    await expect(reader).toBeVisible({ timeout: 90_000 });

    await expect(reader.getByRole('heading', { name: STORY_TITLE })).toBeVisible();
    await expect(reader.getByRole('img', { name: STORY_TITLE })).toBeVisible();
    const bookId = new URL(page.url()).pathname.split('/').pop()!;
    // Pause narration so it cannot advance past page one while we verify manual controls.
    const stop = btn('Stop');
    if (await stop.isVisible()) await stop.click();
    await shot('15-reader');
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByTestId('book-page-text')).toContainText(CHILD_NAME);
    await expect(page.getByText(/Page 1 of \d+/)).toBeVisible();

    await page.getByRole('link', { name: 'Back to My Books' }).click();
    await expect(page.getByRole('heading', { name: 'My Books' })).toBeVisible();
    const card = page.getByTestId('book-card').filter({ hasText: STORY_TITLE });
    await expect(card).toBeVisible({ timeout: 30_000 });
    await expect(card).toHaveAttribute('data-book-status', 'ready');
    await expect(card.getByText('Ready to read')).toBeVisible();

    await shot('16-shelf');
    await card.click();
    await page.getByTestId('book-reader').waitFor();
    await grantPrintCredits(account.uid, 2);

    await btn('Grown-ups').click();
    const books = page.getByTestId('parent-tabs').getByText('Books', { exact: true });
    await passParentPinGuardIfPresent(page, account.pin, books);
    await books.click();
    await page
      .locator('a[href="/parent/books/' + bookId + '"]')
      .first()
      .click();
    await passParentPinGuardIfPresent(page, account.pin, page.getByTestId('book-looks-good'));
    await expect(page.getByTestId('book-print')).toHaveCount(0);
    const steps = page.getByTestId('book-steps');
    await expect(steps.locator('[aria-current="step"]')).toContainText('Check it');
    await shot('17-proof');
    await page.getByTestId('book-looks-good').click();
    await expect(page.getByTestId('book-print')).toBeVisible({ timeout: 30_000 });
    await expect(steps.locator('[aria-current="step"]')).toContainText('Read it together');
    await expect(page.getByTestId('print-unavailable')).toContainText('Choose a size');
    const list = page.getByRole('radiogroup', { name: 'Print template' });
    if (await list.isVisible()) await list.getByRole('radio', { name: new RegExp(SEED.printLayoutName) }).click();
    else await expect(page.getByTestId('print-template-current')).toContainText(SEED.printLayoutName);
    await page.getByTestId('print-template-use').click();
    await expect(page.getByTestId('print-template-state')).toContainText('The pictures for print are ready', {
      timeout: 60_000,
    });
    const orderLink = page.getByRole('link', { name: 'Order a printed copy' });
    await expect(orderLink).toBeVisible({ timeout: 30_000 });
    await shot('18-print');
    await orderLink.click();

    await page.waitForURL(new RegExp(`/books/${bookId}/order$`));
    const format = page.getByRole('radio', { name: new RegExp(SEED.printLayoutName) });
    await expect(format).toBeVisible({ timeout: 30_000 });
    const editions = page.getByTestId('selected-book');
    await expect(editions).toHaveCount(2);
    for (const edition of await editions.all()) {
      await expect(edition).toContainText(STORY_TITLE);
      await expect(edition).toContainText(bookId.slice(-6));
    }
    await shot('19-format');
    await expect(format).toContainText('£19.99');
    await format.click();
    await page.getByLabel('Name', { exact: true }).fill('Olly Parent');
    await page.getByLabel('Address', { exact: true }).fill('1 High Street');
    await page.getByLabel('Town or city').fill('London');
    await page.getByLabel('Postcode').fill('SW1A 1AA');
    await expect(page.getByLabel('Email for order updates')).toHaveValue(account.email);
    await expect(page.getByText('Placing your order locks')).toBeVisible();
    await expect(page.getByText('No payment now')).toBeVisible();
    await shot('20-order');
    await page.getByRole('button', { name: 'Place order' }).click();
    await passParentPinGuardIfPresent(page, account.pin, page.getByTestId('order-book-title'));

    await page.waitForURL(/\/orders\/po_[0-9a-f]+$/, { timeout: 30_000 });
    await expect(page.getByTestId('order-book-title')).toHaveText(`Printed copy of ${STORY_TITLE}`);
    await expect(page.getByText('Waiting for payment').first()).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole('link', { name: /Pages \(PDF\)/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pay £19.99 by card' })).toBeVisible();

    await expect(page.getByText('Check your proofs before paying')).toBeVisible();
    await shot('20-proofs');
    await page.getByRole('button', { name: /Use 1 print credit \(2 left\)/ }).click();
    await passParentPinGuardIfPresent(page, account.pin, page.getByText('Paid, being checked').first());
    await expect(page.getByText('Paid, being checked').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('button', { name: /Pay .* by card/ })).toHaveCount(0);

    await shot('21-paid');
    for (const role of ['Cover', 'Pages']) {
      const url = new URL((await page.getByRole('link', { name: role + ' (PDF)' }).getAttribute('href'))!, page.url());
      expect(['127.0.0.1', 'localhost']).toContain(url.hostname);
      const response = await page.request.get(url.toString(), { maxRedirects: 0 });
      expect(response.ok()).toBeTruthy();
      expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
    }

    await page.goto(profileUrl);
    const openReview = btn('Read-only review');
    await passParentPinGuardIfPresent(page, account.pin, openReview);
    const writes: string[] = [];
    page.on('request', req => {
      const path = new URL(req.url()).pathname;
      if (/^\/api\/(books|children|characters|orders|people|user)(\/|$)/.test(path) &&
          (req.method() !== 'GET' || path.includes('/addresses'))) writes.push(path);
    });
    await openReview.click();
    const review = page.locator('#family-review');
    await expect(review).toContainText('Current level · Growing reader');
    await expect(review.locator('dd')).toHaveCount(5);
    await expect(review.locator('input, select, textarea, form')).toHaveCount(0);
    await expect(review.getByText('£19.99 including UK delivery')).toBeVisible();
    await expect(review.locator('section[aria-live]')).toContainText(STORY_TITLE);
    await expect(review.locator('section[aria-live]')).toContainText(bookId.slice(-6));
    const file = page.waitForEvent('download');
    await btn('Download PDF').click();
    const download = await file;
    expect(download.suggestedFilename()).toBe('StoryPic-review.pdf');
    expect(await download.failure()).toBeNull();
    const bytes = await (await import('node:fs/promises')).readFile(await download.path());
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    await expect(review.getByRole('link', {name: 'Open PDF'})).toHaveAttribute('href', /^blob:/);
    if (process.env.JOURNEY_SCREENSHOTS) await download.saveAs(info.outputPath('download.pdf'));
    await shot('22-review');
    await page.emulateMedia({ media: 'print' });
    await expect(review.getByRole('button')).toHaveCount(0);
    await expect(review.getByTestId('selected-book').last()).toBeVisible();
    await expect(page.getByTestId('parent-tabs')).toBeHidden();
    if (process.env.JOURNEY_SCREENSHOTS) await page.pdf({ path: info.outputPath('review.pdf'), format: 'A4' });
    await page.emulateMedia({ media: 'screen' });
    expect(writes).toEqual([]);
    await btn('Exit review').click();
    await expect(level).toHaveValue('growing');
  });
});
