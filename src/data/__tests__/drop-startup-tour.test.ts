import { describe, expect, it } from 'vitest';
import { cleanupPlan, TOUR_ID } from '../../../scripts/drop-startup-tour.mjs';

describe('drop-startup-tour cleanupPlan', () => {
  it('deletes the parent tour and drops the startup fields everywhere else', () => {
    expect(cleanupPlan('helpWizards', TOUR_ID, { isDefaultStartup: true })).toEqual({ action: 'delete' });
    expect(cleanupPlan('helpWizards', 'writer-guide', { isDefaultStartup: false })).toEqual({ action: 'drop', fields: ['isDefaultStartup'] });
    expect(cleanupPlan('helpWizards', 'writer-guide', {})).toEqual({ action: 'none' });
    expect(cleanupPlan('users', 'u1', { hasCompletedStartupWizard: true })).toEqual({ action: 'drop', fields: ['hasCompletedStartupWizard'] });
    expect(cleanupPlan('users', 'u1', { email: 'a@b' })).toEqual({ action: 'none' });
  });
});
