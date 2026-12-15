import { test, expect, type Page } from 'playwright/test';
import { cleanupAdminUser, createAdminUser, emulatorFirestore } from './helpers/emulator';

/**
 * @admin — the story ledger is edited on a story type's Prompt Config tab and
 * saved through the one write path with its new fields (exactly, named items).
 */
const PASSWORD = 'e2e-admin-Passw0rd!';
const TYPE_ID = 'e2e-ledger-hunt';

async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL(/\/admin/, { timeout: 30_000 });
}

test.describe('story ledger editor @admin', () => {
  let admin: { email: string; uid: string } | undefined;

  test.beforeAll(async () => {
    admin = await createAdminUser('ledger', PASSWORD);
    await emulatorFirestore().collection('storyTypes').doc(TYPE_ID).set({
      name: 'E2E Ledger Hunt',
      shortDescription: 'Find the lost picnic things',
      status: 'draft',
      ageFrom: 3,
      ageTo: 5,
      arcTemplate: { steps: [{ id: 'start', label: 'Start' }, { id: 'end', label: 'End' }] },
      promptConfig: { roleDefinition: 'You tell a picnic hunt.', storyBeatInstructions: 'One short paragraph.' },
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  test.afterAll(async () => {
    await emulatorFirestore().collection('storyTypes').doc(TYPE_ID).delete();
    if (admin) await cleanupAdminUser(admin.uid, 'unused');
  });

  test('sets an exact count and a named item, and they are stored', async ({ page }) => {
    test.setTimeout(120_000);
    await signIn(page, admin!.email);
    await page.goto('/admin/storyTypes');
    await page.getByText('Find the lost picnic things').click();
    await page.getByRole('button', { name: 'Prompt Config' }).click();
    await expect(page.getByText('Not set: the engine uses its defaults.')).toBeVisible();
    await page.getByRole('button', { name: "Set this story's own ledger" }).click();

    const firstKind = page.locator('div.rounded-lg.border.p-3').first();
    await firstKind.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Exactly' }).click();
    await firstKind.getByRole('spinbutton').fill('2');
    await firstKind.getByPlaceholder('the birthday cake').fill('the cake');
    await firstKind.getByPlaceholder('the birthday cake').press('Enter');
    await page.screenshot({ path: 'test-results/story-ledger-editor.png', fullPage: true });
    await page.getByRole('button', { name: 'Save Prompt Config' }).click();

    await expect
      .poll(async () => (await emulatorFirestore().collection('storyTypes').doc(TYPE_ID).get()).data()?.promptConfig?.ledger?.threadKinds?.[0], { timeout: 30_000 })
      .toMatchObject({ kind: 'question', exactly: 2, seeds: ['the cake'] });
  });
});
