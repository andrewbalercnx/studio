import { test, expect } from 'playwright/test';
import { SEED, WIZARD_FIXTURE, cleanupFunnelAccount, emulatorFirestore, seedCatalog } from './helpers/emulator';
import {
  createChildViaParentUI,
  openChildAppAs,
  signUpNewParent,
  type ParentAccount,
} from './helpers/flows';

/**
 * @funnel — THE blocking happy-path spec.
 *
 * Covers the activation funnel end-to-end against the Firebase emulator with
 * the TEST_MODE AI seam active on the server:
 *
 *   signup → parent creates child → Who's reading → choose a creation mode →
 *   play the Story Wizard turn by turn (POST /api/stories, /turns) →
 *   story.finish → Story complete → choose Form + Style → POST /api/books →
 *   server pipeline → book ready → reader shows pages → My Stories / My Books
 *
 * Determinism notes:
 *  - Story creation runs through the real creation routes; with TEST_MODE=1
 *    the wizard engine returns fixture questions (four, three options each)
 *    and a fixture story titled "<child>'s Big Day". `story.finish` and the
 *    Book pipeline run as jobs on the e2e server's in-process dispatcher
 *    (JOBS_DISPATCHER forced to in-process), with fixtures instead of models.
 *  - The browser only creates the Story, sends answers and creates the Book;
 *    it watches the Story, its turns and the Book with read-only listeners.
 *  - Checkout/pay is out of scope (Stripe deferred to sprint WG-1).
 */

const CHILD_NAME = 'Ellie Test';
const STORY_TITLE = WIZARD_FIXTURE.title(CHILD_NAME);

test.describe('parent activation funnel @funnel', () => {
  test.beforeAll(async () => {
    await seedCatalog();
  });

  let account: ParentAccount | undefined;

  test.afterEach(async () => {
    if (account) {
      await cleanupFunnelAccount({ uid: account.uid });
      account = undefined;
    }
  });

  test('signup → create child → play a story → book (Form + Style) → book ready → read', async ({ page }) => {
    test.setTimeout(240_000);

    // ── 1. Signup (creates account + PIN, lands on Who's reading) ──
    // No placeholder child is seeded any more (W1-C); a fresh account is asked for a first child.
    account = await signUpNewParent(page, 'funnel');
    await expect(page.getByRole('link', { name: 'Add a child' })).toBeVisible();

    // ── 2. Parent creates a child (PIN guard if shown + create dialog) ──
    await createChildViaParentUI(page, account, CHILD_NAME);
    // Spoken story choices are off until a parent turns them on, on the child's page.
    await page.getByTestId('home-children').getByRole('link', { name: new RegExp(CHILD_NAME) }).first().click();
    const spoken = page.getByTestId('child-spoken-turns');
    await expect(spoken).toHaveAttribute('aria-checked', 'false', { timeout: 15_000 });
    await spoken.click();
    await expect(spoken).toHaveAttribute('aria-checked', 'true');

    // ── 3. The child app: pick the new child on "Who's reading?" ──
    await openChildAppAs(page, CHILD_NAME);

    // ── 4. Choose how to make the story (server list: GET /api/creation-modes) ──
    const childId = new URL(page.url()).pathname.split('/')[2];
    await page.getByTestId('home-new-story').click();
    await expect(
      page.getByRole('heading', { name: 'How do you want to create your story?' }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(SEED.secondGeneratorName)).toBeVisible();
    const wizardCard = page.getByTestId('mode-card').filter({ hasText: SEED.generatorName });
    await expect(wizardCard).toBeVisible();
    await wizardCard.click();

    // ── 5. Play: POST /api/stories made the Story; each answer is a turn ──
    await page.waitForURL(/\/child\/[^/]+\/create\/st_[0-9a-f]+$/, { timeout: 30_000 });
    const storyId = new URL(page.url()).pathname.split('/').pop()!;
    for (let q = 0; q < WIZARD_FIXTURE.questions.length; q++) {
      await expect(page.getByTestId('story-prompt')).toHaveText(WIZARD_FIXTURE.questions[q], { timeout: 30_000 });
      await expect(page.getByTestId('story-progress')).toHaveText(`Step ${q + 1} of ${WIZARD_FIXTURE.questions.length}`);
      const options = page.getByTestId('story-option');
      await expect(options).toHaveCount(3);
      // The options are rendered with names, never cast tokens.
      await expect(options.nth(1)).toContainText(CHILD_NAME);
      // Spoken story choices are on (turned on above), so the turn is read aloud: the first tap reads a card and
      // lifts it, and "This one!" chooses it. Two taps, so nothing is chosen by accident.
      if (q === 0) await expect(page.getByTestId('story-hear-prompt')).toBeVisible();
      await options.first().click();
      await expect(options.first()).toHaveAttribute('aria-pressed', 'true');
      await page.getByTestId('story-option-choose').click();
      // The choice animation: the options not picked leave while the answer is sent.
      if (q === 0) await expect(page.getByTestId('story-option-card').nth(1)).toHaveAttribute('style', /e2eExit/);
    }

    // ── 6. Story complete (story.finish on the server) → Form + Style ──
    await expect(page.getByRole('heading', { name: 'Choose Your Book Type' })).toBeVisible({
      timeout: 60_000,
    });

    // ── 6b. "Keep Captain Pickle as a friend?" before the book, for each character the story made.
    // The test-mode wizard makes no one up, so stand in for one the storyteller made, then come back.
    await addStoryMadeCharacter(storyId, account.uid, 'Captain Pickle');
    await page.goto(`/child/${childId}/create/${storyId}`);
    await expect(page.getByTestId('keep-friend-question')).toHaveText('Keep Captain Pickle as a friend?', { timeout: 60_000 });
    await page.getByTestId('keep-friend-yes').click();
    await expect
      .poll(async () => (await emulatorFirestore().collection('characters').doc(`${storyId}-pickle`).get()).data()?.keep, { timeout: 15_000 })
      .toBe('kept');
    await expect(page.getByRole('heading', { name: 'Choose Your Book Type' })).toBeVisible({ timeout: 60_000 });
    await page.waitForURL(/\/child\/[^/]+\/create-book\/st_[0-9a-f]+$/);
    await page.getByText(SEED.outputTypeLabel).click();

    await expect(page.getByRole('heading', { name: 'Pick Your Art Style' })).toBeVisible();
    // A tap only picks the look; nothing is made (or spent) until "Make my book!".
    await page.getByText(SEED.imageStyleTitle).click();
    await expect(page.getByTestId('book-style').filter({ hasText: SEED.imageStyleTitle })).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/\/create-book\/st_[0-9a-f]+$/);
    await page.getByTestId('book-make').click();

    // ── 7. POST /api/books → the Book's page; the server makes the book ──
    await page.waitForURL(/\/child\/[^/]+\/book\/bk_[0-9a-f]+$/, { timeout: 30_000 });

    // The page only watches books/{id} and the Manuscript. With TEST_MODE
    // fixtures the jobs finish in seconds and the reader replaces the
    // progress view once the server sets the Book to `ready`.
    const reader = page.getByTestId('book-reader');
    await expect(reader).toBeVisible({ timeout: 90_000 });

    // ── 8. The reader shows the pages: the cover with the title, then words ──
    await expect(reader.getByRole('heading', { name: STORY_TITLE })).toBeVisible();
    await expect(reader.getByRole('img', { name: STORY_TITLE })).toBeVisible();
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByTestId('book-page-text')).toContainText(CHILD_NAME);
    await expect(page.getByText(/Page 1 of \d+/)).toBeVisible();

    // ── 9. My Books lists the finished Book with the server's status ──
    await page.getByRole('link', { name: 'Back to My Books' }).click();
    await expect(page.getByRole('heading', { name: 'My Books' })).toBeVisible();
    const card = page.getByTestId('book-card').filter({ hasText: STORY_TITLE });
    await expect(card).toBeVisible({ timeout: 30_000 });
    await expect(card).toHaveAttribute('data-book-status', 'ready');
    await expect(card.getByText('Ready to read')).toBeVisible();

    // ── 10. My Stories lists the Story as ready (GET /api/stories) and reads it ──
    await page.goto(`/child/${childId}`);
    // The home's count comes from the server (GET /api/library/summary) and links to the list.
    await expect(page.getByTestId('home-my-books')).toContainText('1 book →', { timeout: 30_000 });
    await expect(page.getByTestId('home-my-stories')).toContainText('1 story →');
    await page.getByTestId('home-my-stories').click();
    const storyCard = page.getByTestId('story-card').filter({ hasText: STORY_TITLE });
    await expect(storyCard).toBeVisible({ timeout: 30_000 });
    await expect(storyCard).toHaveAttribute('data-story-status', 'complete');
    await storyCard.getByRole('link', { name: 'Read Story' }).click();
    // The one reader: a title page, then a paragraph a page (split on the server), then "The end!".
    await expect(page.getByRole('heading', { name: STORY_TITLE })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByTestId('story-text')).toContainText(CHILD_NAME);
    await expect(page.getByTestId('story-text')).not.toContainText('[[cast:');
    await expect(page.getByTestId('reader-page-label')).toHaveText(/^Page 1 of [2-9]$/);
    for (let i = 0; i < 8 && (await page.getByTestId('reader-end').count()) === 0; i++) {
      await page.getByRole('button', { name: 'Next page' }).click();
    }
    await expect(page.getByTestId('reader-end')).toContainText('The end!');
    await expect(page.getByRole('link', { name: 'Read the picture book' })).toBeVisible();
  });
});

/** A character as the storyteller makes one: in `characters` (`origin: 'story'`) and in the Story's cast. */
async function addStoryMadeCharacter(storyId: string, ownerUid: string, displayName: string): Promise<void> {
  const db = emulatorFirestore();
  const id = `${storyId}-pickle`;
  const story = db.collection('stories').doc(storyId);
  const data = (await story.get()).data();
  await db.collection('characters').doc(id).set({ ownerUid, displayName, type: 'Other', childId: data?.childId, origin: 'story', originStoryId: storyId, likeness: { photos: [] } });
  await story.update({ cast: [...(data?.cast ?? []), { castId: id, ref: { kind: 'character', id }, role: 'supporting', addedBy: 'ai' }] });
}
