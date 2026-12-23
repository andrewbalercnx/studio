/**
 * Pure decision logic for the parent PIN guard (unit-tested; no React).
 *
 * The guard persists its last successful validation in
 * sessionStorage["storypic.parentGuard.lastValidatedAt:<uid>"]. On mount the
 * provider hydrates that value; a hard reload INSIDE the unexpired window must
 * restore the validated state without re-prompting (probe finding
 * `pin-guard--grace-lost-on-full-reload`). Consumers must therefore wait for
 * hydration before deciding to open the PIN modal — see useParentGuard's
 * `isGuardHydrated` and components/parent/parent-guard.tsx.
 */

export const GUARD_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

export type GuardHydrationResult = {
  /** Restored validation timestamp, or null when absent/invalid/expired. */
  lastValidatedAt: number | null;
  /** True when the stored value is garbage or expired and should be removed. */
  shouldClear: boolean;
};

export function interpretStoredGuardTimestamp(
  storedValue: string | null,
  nowMs: number,
  timeoutMs: number = GUARD_TIMEOUT_MS,
): GuardHydrationResult {
  if (storedValue === null || storedValue === '') {
    return { lastValidatedAt: null, shouldClear: false };
  }
  const parsed = Number(storedValue);
  if (Number.isNaN(parsed)) {
    return { lastValidatedAt: null, shouldClear: true };
  }
  const isExpired = nowMs - parsed >= timeoutMs;
  if (isExpired) {
    return { lastValidatedAt: null, shouldClear: true };
  }
  return { lastValidatedAt: parsed, shouldClear: false };
}

/**
 * Whether the header may show grown-up chrome ("Switch to Parent", the staff menu and the Report
 * Issue button; a parent's Plan, settings and Sign out are on the parent app's Account tab). Admins
 * and writers always see theirs; a family's device
 * shows it only while the PIN is valid and no child is playing. Otherwise the header shows the
 * lock, which asks for the PIN (or, inside the grace window, goes straight to the parent home).
 * Rationale: after a hand-over the guard has ended, so a child who leaves their own pages (Switch
 * child) meets the lock, never Sign out or the plan (issue #180).
 */
export function showsGrownUpChrome(roleMode: string, guardValidated: boolean): boolean {
  if (roleMode === 'admin' || roleMode === 'writer') return true;
  if (roleMode === 'child') return false;
  return guardValidated;
}

