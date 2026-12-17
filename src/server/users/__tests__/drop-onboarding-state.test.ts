import { describe, expect, it } from 'vitest';
import { migrationPatch } from '../../../../scripts/drop-onboarding-state.mjs';

describe('drop-onboarding-state migrationPatch', () => {
  it('moves the tips seen and drops the checklist state', () => {
    expect(migrationPatch({ email: 'a' })).toBeNull();
    expect(migrationPatch({ onboardingState: { tipsSeen: { storyCreation: true } } })).toEqual({ tipsSeen: { storyCreation: true }, onboardingState: 'DELETE' });
    // Finished or dismissed: the tips were held back, so they count as seen.
    expect(migrationPatch({ onboardingState: { completedAtMs: 1 } })?.tipsSeen).toEqual({ storyCreation: true, artGeneration: true });
    expect(migrationPatch({ onboardingState: { dismissed: true } })?.tipsSeen).toEqual({ storyCreation: true, artGeneration: true });
    // A tip claimed through the new route is kept.
    expect(migrationPatch({ onboardingState: {}, tipsSeen: { artGeneration: true } })?.tipsSeen).toEqual({ artGeneration: true });
  });
});
