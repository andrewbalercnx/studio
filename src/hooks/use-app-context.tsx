
'use client';

import React, { createContext, useContext, useState, useMemo, useEffect, useCallback } from 'react';
import { useUser } from '@/firebase/auth/use-user';
import type { AppRoleMode } from '@/lib/types';
import type { ChildView } from '@/lib/api';
import { usePerson } from '@/lib/people/use-people';
import { syncPersonaCookie } from '@/lib/persona-client';

interface AppContextType {
  roleMode: AppRoleMode;
  activeChildId: string | null;
  /** True once activeChildId has been read back from this device's storage. */
  activeChildHydrated: boolean;
  activeChildProfile: ChildView | null;
  activeChildProfileLoading: boolean;
  setActiveChildId: (childId: string | null) => void;
  /**
   * Set the persona cookie again for the active child. The parent pages clear the cookie but keep
   * the active child, so the child app calls this when it opens.
   */
  resyncPersona: () => void;
  switchToParentMode: () => void;
  activeWizard: ActiveWizard | null;
  startWizard: (wizardId: string) => void;
  advanceWizard: () => void;
  goBackWizard: () => void;
  closeWizard: () => void;
  /**
   * The path the root not-found page is showing, or null. The help wizard reads it to tell a
   * tour step whose route has been withdrawn, instead of pushing that route again.
   */
  notFoundPath: string | null;
  setNotFoundPath: (path: string | null) => void;
}

/** A running help wizard. `returnUrl` is where the tour started, kept across reloads. */
export type ActiveWizard = { id: string; step: number; returnUrl?: string };

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppContextProvider({ children }: { children: React.ReactNode }) {
  const { user, idTokenResult, loading: userLoading } = useUser();
  const [activeChildId, setActiveChildIdState] = useState<string | null>(null);
  const [activeChildHydrated, setActiveChildHydrated] = useState(false);
  // The child whose persona cookie is being written. Their profile is read only once it is set:
  // a read sent with another child's cookie is refused.
  const [personaPendingFor, setPersonaPendingFor] = useState<string | null>(null);
  const [activeWizardState, setActiveWizardState] = useState<ActiveWizard | null>(null);
  const [notFoundPath, setNotFoundPath] = useState<string | null>(null);

  // Persist wizard state to sessionStorage so it survives page navigations
  const setActiveWizard = useCallback((value: ActiveWizard | null | ((prev: ActiveWizard | null) => ActiveWizard | null)) => {
    setActiveWizardState(prev => {
      const newValue = typeof value === 'function' ? value(prev) : value;
      if (typeof window !== 'undefined') {
        if (newValue) {
          sessionStorage.setItem('activeWizard', JSON.stringify(newValue));
        } else {
          sessionStorage.removeItem('activeWizard');
        }
      }
      return newValue;
    });
  }, []);

  // Hydrate wizard state from sessionStorage on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const stored = sessionStorage.getItem('activeWizard');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (parsed && typeof parsed.id === 'string' && typeof parsed.step === 'number') {
            setActiveWizardState(parsed);
          }
        } catch (e) {
          sessionStorage.removeItem('activeWizard');
        }
      }
    }
  }, []);

  // The active child through the API (`PersonView`, slice 6.2): the server checks the owner
  // (help-* tour samples are readable by anyone signed in). Wait until auth is fully ready.
  const authReady = !!user && !userLoading && !!idTokenResult;
  const personaReady = personaPendingFor === null || personaPendingFor !== activeChildId;
  const { person: activeChildProfile, loading: profileLoading } = usePerson('child', authReady && personaReady ? activeChildId : null);
  const activeChildProfileLoading = profileLoading || !personaReady;

  useEffect(() => {
    const storedChildId = typeof window !== 'undefined' ? localStorage.getItem('activeChildId') : null;
    if (storedChildId) {
      setActiveChildIdState(storedChildId);
      console.debug('[AppContext] hydrated activeChildId from storage', storedChildId);
    }
    setActiveChildHydrated(true);
  }, []);

  useEffect(() => {
    if (userLoading) return;
    if (!user) {
      console.debug('[AppContext] clearing activeChildId because user signed out');
      setActiveChildIdState(null);
      if (typeof window !== 'undefined') {
        localStorage.removeItem('activeChildId');
      }
      // Sign-out also clears the server-side persona cookie (fire-and-forget;
      // DELETE needs no token, which is why it works after signOut()).
      void syncPersonaCookie(null, null);
    }
  }, [user, userLoading]);

  const setActiveChildId = useCallback((childId: string | null) => {
    if (childId === activeChildId) {
      console.debug('[AppContext] setActiveChildId called with same value, skipping', childId);
      return;
    }
    console.debug('[AppContext] setActiveChildId called with', childId);
    setActiveChildIdState(childId);
    // Mirror the persona to the signed httpOnly cookie (chokepoints fail open when the cookie is
    // missing). The new child's profile is read once it is written.
    setPersonaPendingFor(childId);
    void syncPersonaCookie(user, childId).finally(() =>
      setPersonaPendingFor((pending) => (pending === childId ? null : pending))
    );
    if (typeof window === 'undefined') return;
    if (childId) {
      localStorage.setItem('activeChildId', childId);
    } else {
      localStorage.removeItem('activeChildId');
    }
  }, [activeChildId, user]);

  useEffect(() => {
    console.debug('[AppContext] activeChildId now', activeChildId);
  }, [activeChildId]);

  const resyncPersona = useCallback(() => {
    if (user && activeChildId) void syncPersonaCookie(user, activeChildId);
  }, [user, activeChildId]);

  const switchToParentMode = useCallback(() => {
    setActiveChildId(null);
  }, [setActiveChildId]);

  const roleMode = useMemo((): AppRoleMode => {
    if (userLoading) return 'unknown';
    if (!user) return 'parent'; // Default for unauthenticated users

    const claims = idTokenResult?.claims;
    if (claims?.isAdmin) return 'admin';
    if (claims?.isWriter) return 'writer';

    if (activeChildId && activeChildProfile) return 'child';

    return 'parent';
  }, [user, idTokenResult, userLoading, activeChildId, activeChildProfile]);
  
  const startWizard = (wizardId: string) =>
    setActiveWizard({
      id: wizardId,
      step: 0,
      returnUrl: typeof window !== 'undefined' ? window.location.pathname : undefined,
    });
  const advanceWizard = () => setActiveWizard(prev => prev ? { ...prev, step: prev.step + 1 } : null);
  const goBackWizard = () => setActiveWizard(prev => prev && prev.step > 0 ? { ...prev, step: prev.step - 1 } : prev);
  const closeWizard = () => setActiveWizard(null);

  const value = {
    roleMode,
    activeChildId,
    activeChildHydrated,
    activeChildProfile,
    activeChildProfileLoading,
    setActiveChildId,
    resyncPersona,
    switchToParentMode,
    activeWizard: activeWizardState,
    startWizard,
    advanceWizard,
    goBackWizard,
    closeWizard,
    notFoundPath,
    setNotFoundPath,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppContextProvider');
  }
  return context;
}
