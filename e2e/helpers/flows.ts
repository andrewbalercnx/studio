/**
 * Reusable UI flows for the E2E suite. Web-first assertions only — no
 * waitForTimeout (banned, see docs/testing/e2e.md).
 */
import { expect, type Locator, type Page } from 'playwright/test';
import { E2E_PASSWORD, E2E_PIN, uniqueEmail } from './test-env';
import { findUidByEmail } from './emulator';

export type ParentAccount = {
  email: string;
  password: string;
  pin: string;
  uid: string;
};

/**
 * Drive the real signup UI: creates the auth user, the users/{uid} profile and
 * sets the parent PIN, then lands on Who's reading (the root sends a signed-in parent there), which
 * asks for a first child (signup no longer auto-seeds a placeholder
 * child — W1-C probe fix). Returns the new account incl. its emulator uid.
 *
 * Note: signup also primes the parent-PIN guard's 5-minute grace window, so
 * parent routes visited soon after signup will NOT show the PIN dialog.
 */
export async function signUpNewParent(page: Page, tag: string): Promise<ParentAccount> {
  const email = uniqueEmail(tag);

  await page.goto('/signup');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
  await page.getByLabel('4-Digit Parent PIN').fill(E2E_PIN);
  await page.getByLabel('Confirm PIN').fill(E2E_PIN);
  await page.getByRole('button', { name: 'Sign Up' }).click();

  // Post-signup landing: Who's reading. Race the
  // failure toast so a signup error reports its actual message instead of a
  // bare timeout (seen rarely under heavy local test parallelism).
  const whoIsPlaying = page.getByRole('heading', { name: /who['’]s reading/i });
  const failureToast = page.getByText('Sign-up failed');
  await expect(whoIsPlaying.or(failureToast).first()).toBeVisible({ timeout: 30_000 });
  if (await failureToast.isVisible()) {
    const toastText = await page.getByRole('region', { name: /notifications/i }).innerText();
    throw new Error(`Signup failed for ${email}: ${toastText.replace(/\s+/g, ' ').trim()}`);
  }

  const uid = await findUidByEmail(email);
  return { email, password: E2E_PASSWORD, pin: E2E_PIN, uid };
}

/**
 * Complete the parent PIN guard modal if/when it appears.
 *
 * Since the fresh-PIN grace (515c81b) the modal does NOT appear within the
 * guard window right after signup, so the dialog is optional.
 */
export async function passParentPinGuard(page: Page, pin: string): Promise<void> {
  const dialog = page.getByRole('dialog');
  const pinPrompt = dialog.getByText('Enter Parent PIN');
  try {
    await expect(pinPrompt).toBeVisible({ timeout: 5_000 });
  } catch {
    // Guard window still open (fresh-PIN grace) — no modal to pass.
    return;
  }
  await dialog.locator('input[type="password"]').fill(pin);
  await dialog.getByRole('button', { name: /unlock|verify|confirm|submit/i }).click();
  await expect(dialog).toBeHidden({ timeout: 15_000 });
}

/**
 * Wait for a parent page to become usable, passing the PIN guard only if it
 * actually appears. Needed since the fresh-PIN grace (W1-C): right after
 * signup the guard is pre-validated for 5 minutes, so the dialog may
 * legitimately never show. Races the PIN dialog against `ready` (a locator
 * proving the page content is interactive) and resolves either way.
 */
export async function passParentPinGuardIfPresent(
  page: Page,
  pin: string,
  ready: Locator,
): Promise<void> {
  const pinPrompt = page.getByRole('dialog').getByText('Enter Parent PIN');
  await expect(ready.or(pinPrompt).first()).toBeVisible({ timeout: 30_000 });
  if (await pinPrompt.isVisible().catch(() => false)) {
    await passParentPinGuard(page, pin);
  }
  await expect(ready).toBeVisible({ timeout: 30_000 });
}

/**
 * Create a child through the guided setup's first screen (name and birthday; PIN guard handled if
 * shown — within 5 minutes of signup the fresh-PIN grace skips it). The rest of the setup is
 * optional and skipped. Leaves the browser on /parent/children with the new child visible.
 */
export async function createChildViaParentUI(
  page: Page,
  account: ParentAccount,
  childName: string,
): Promise<void> {
  await page.goto('/parent/setup');
  const nameBox = page.getByLabel('Their name');
  await passParentPinGuardIfPresent(page, account.pin, nameBox);

  await nameBox.fill(childName);
  await pickBirthday(page, 'May', String(new Date().getFullYear() - 5));
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText(`Add a photo of ${childName}`)).toBeVisible({ timeout: 15_000 });

  await page.goto('/parent');
  await expect(page.getByTestId('home-children').getByText(childName).first()).toBeVisible({ timeout: 15_000 });
}

/** Choose a birthday month and year in the guided setup or on a child's page. */
export async function pickBirthday(page: Page, month: string, year: string): Promise<void> {
  await page.getByTestId('birthday-month').click();
  await page.getByRole('option', { name: month, exact: true }).click();
  await page.getByTestId('birthday-year').click();
  await page.getByRole('option', { name: year, exact: true }).click();
}

/**
 * Open the child app as a child through "Who's reading?" (no child active yet, so no PIN).
 * Ends on that child's home.
 */
export async function openChildAppAs(page: Page, childName: string): Promise<void> {
  await page.goto('/child');
  await expect(page.getByRole('heading', { name: /who['’]s reading/i })).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('whos-reading-child').filter({ hasText: childName }).click();

  // The child's home.
  await expect(page.getByRole('heading', { name: `Hi, ${childName}!` })).toBeVisible({ timeout: 30_000 });
}
