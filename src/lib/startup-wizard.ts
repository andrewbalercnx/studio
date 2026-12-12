/**
 * When the default startup tour may start for a signed-in account.
 *
 * The startup tour is the parent walkthrough. It starts as soon as a new account is on a parent
 * surface, and waits while the account is signing up, on a child surface, or has a child selected:
 * a tour that opens over a child's screen and pulls the tab back to /parent is the wrong moment.
 */
const DEFERRED_PREFIXES = ['/signup', '/login', '/auth', '/child', '/kids'];

export type StartupWizardState = {
  pathname: string | null;
  /** The users/{uid} document has been read; false while it is still being created at signup. */
  profileExists: boolean;
  hasCompletedStartupWizard: boolean;
  /** A child is selected (child mode). */
  activeChildId: string | null;
  /** Some tour is already running. */
  wizardRunning: boolean;
};

export function isDeferredStartupPath(pathname: string | null): boolean {
  if (!pathname) return true;
  return DEFERRED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function shouldStartStartupWizard(s: StartupWizardState): boolean {
  if (!s.profileExists || s.hasCompletedStartupWizard) return false;
  if (s.wizardRunning || s.activeChildId) return false;
  return !isDeferredStartupPath(s.pathname);
}
