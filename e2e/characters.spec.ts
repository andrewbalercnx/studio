import { test, expect } from 'playwright/test';
import { cleanupFunnelAccount, findChildId, seedCatalog } from './helpers/emulator';
import { createChildViaParentUI, passParentPinGuardIfPresent, signUpNewParent, type ParentAccount } from './helpers/flows';

/**
 * @characters — a child's likeness (slice 5.7) and their world, on the child page, against the
 * emulator with TEST_MODE on the server (likeness jobs run in-process and write fixtures).
 *
 *   add a child without photos → an "imagined" avatar drawn from the
 *   description → add a photo → appearance and portrait ready (no longer "imagined")
 *   add a grandparent with a photo → only after the consent tick
 *
 * Every step goes through `/api/children/**`: the browser no longer writes
 * child documents (the rules refuse it).
 */
const CHILD_NAME = 'Pia Portrait';

// Minimal 1×1 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI6QAAAABJRU5ErkJggg==', 'base64');

test.describe('child likeness @characters', () => {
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

  test('imagined avatar → photo → appearance and portrait, on the child page', async ({ page }) => {
    test.setTimeout(120_000);
    account = await signUpNewParent(page, 'likeness');
    await createChildViaParentUI(page, account, CHILD_NAME);
    const childId = await findChildId(account.uid, CHILD_NAME);

    // ── 1. No photos yet: the picture is imagined from the words ──
    await page.goto(`/parent/children/${childId}`);
    const panel = page.getByTestId('child-looks').getByTestId('likeness-panel');
    await passParentPinGuardIfPresent(page, account.pin, panel);
    await expect(panel.getByTestId('likeness-avatar')).toBeVisible({ timeout: 30_000 });
    await expect(panel.getByTestId('likeness-imagined')).toBeVisible();
    await expect(panel.getByText(/No photos yet/)).toBeVisible();

    // ── 2. A photo: appearance and portrait come from it ──
    // On a phone "Take a photo" opens the rear camera and comes first; a desktop shows only the
    // photo library. The phone run sends its photo through the camera input.
    const touch = await page.evaluate(() => window.matchMedia('(pointer: coarse)').matches);
    const photoInput = touch ? 'likeness-photo-input-camera' : 'likeness-photo-input';
    if (touch) {
      await expect(panel.getByTestId('likeness-photo-input-take')).toBeVisible();
      await expect(panel.getByTestId('likeness-photo-input-camera')).toHaveAttribute('capture', 'environment');
    } else {
      await expect(panel.getByTestId('likeness-photo-input-take')).toHaveCount(0);
    }
    await expect(panel.getByTestId('likeness-photo-input-choose')).toBeVisible();
    await panel.getByTestId(photoInput).setInputFiles({ name: 'pia.png', mimeType: 'image/png', buffer: PNG });
    await expect(panel.getByAltText('Photo 1')).toBeVisible({ timeout: 30_000 });
    await expect(panel.getByTestId('likeness-appearance')).toBeVisible({ timeout: 45_000 });
    await expect(panel.getByTestId('likeness-portrait')).toBeVisible({ timeout: 45_000 });
    await expect(panel.getByTestId('likeness-imagined')).toBeHidden({ timeout: 45_000 });

    // ── 3. After a reload the server still has it all (read back through the route) ──
    // (Under the emulator the stored URLs point at production Storage, so we check the
    // elements, not that the image bytes load.)
    await page.reload();
    const again = page.getByTestId('child-looks').getByTestId('likeness-panel');
    await passParentPinGuardIfPresent(page, account.pin, again);
    await expect(again.getByTestId('likeness-portrait')).toBeVisible({ timeout: 30_000 });
    await expect(again.getByAltText('Photo 1')).toBeVisible();
    await expect(again.getByTestId('likeness-imagined')).toBeHidden();
  });

  test("someone in the child's world: a photo of them needs the consent tick", async ({ page }) => {
    test.setTimeout(90_000);
    account = await signUpNewParent(page, 'world');
    await createChildViaParentUI(page, account, CHILD_NAME);
    const childId = await findChildId(account.uid, CHILD_NAME);

    await page.goto(`/parent/children/${childId}`);
    const world = page.getByTestId('child-world');
    await passParentPinGuardIfPresent(page, account.pin, world);
    await world.getByTestId('world-add').click();
    const form = world.getByTestId('friend-form');
    await form.getByRole('radio', { name: /Family/ }).click();
    await form.getByLabel('Name').fill('Gran Pat');
    await form.getByRole('radio', { name: 'Grandma' }).click();
    await form.getByLabel('A photo (optional)').setInputFiles({ name: 'gran.png', mimeType: 'image/png', buffer: PNG });

    const add = form.getByRole('button', { name: /Add to .* world/ });
    await expect(add).toBeDisabled();
    await form.getByTestId('photo-consent').click();
    await add.click();

    await expect(world.getByText('Gran Pat')).toBeVisible({ timeout: 30_000 });
    await expect(world.getByText('Grandma', { exact: true })).toBeVisible();
  });
});
