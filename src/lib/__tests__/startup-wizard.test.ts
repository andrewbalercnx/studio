import { describe, expect, it } from 'vitest';
import { shouldStartStartupWizard, type StartupWizardState } from '@/lib/startup-wizard';

const newParentHome: StartupWizardState = {
  pathname: '/',
  profileExists: true,
  hasCompletedStartupWizard: false,
  activeChildId: null,
  wizardRunning: false,
};

describe('shouldStartStartupWizard', () => {
  it('starts for a new account on the home page', () => {
    expect(shouldStartStartupWizard(newParentHome)).toBe(true);
  });

  it('starts on parent pages', () => {
    expect(shouldStartStartupWizard({ ...newParentHome, pathname: '/parent/children' })).toBe(true);
  });

  it('waits while the profile is still being created at signup', () => {
    expect(shouldStartStartupWizard({ ...newParentHome, profileExists: false })).toBe(false);
  });

  it('never starts again once completed', () => {
    expect(shouldStartStartupWizard({ ...newParentHome, hasCompletedStartupWizard: true })).toBe(false);
  });

  it('waits in child mode and on child surfaces', () => {
    expect(shouldStartStartupWizard({ ...newParentHome, activeChildId: 'c1' })).toBe(false);
    expect(shouldStartStartupWizard({ ...newParentHome, pathname: '/child/c1' })).toBe(false);
    expect(shouldStartStartupWizard({ ...newParentHome, pathname: '/kids/create' })).toBe(false);
  });

  it('waits on signup and login', () => {
    expect(shouldStartStartupWizard({ ...newParentHome, pathname: '/signup' })).toBe(false);
    expect(shouldStartStartupWizard({ ...newParentHome, pathname: '/login' })).toBe(false);
  });

  it('does not interrupt another tour', () => {
    expect(shouldStartStartupWizard({ ...newParentHome, wizardRunning: true })).toBe(false);
  });

  it('does not treat /kidsfoo as a child surface', () => {
    expect(shouldStartStartupWizard({ ...newParentHome, pathname: '/kidsfoo' })).toBe(true);
  });
});
