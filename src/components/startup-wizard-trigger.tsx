'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useUser } from '@/firebase/auth/use-user';
import { useFirestore } from '@/firebase';
import { useAppContext } from '@/hooks/use-app-context';
import { doc, onSnapshot, updateDoc, collection, query, where, getDocs, limit } from 'firebase/firestore';
import type { UserProfile, HelpWizard } from '@/lib/types';
import { shouldStartStartupWizard } from '@/lib/startup-wizard';

/**
 * StartupWizardTrigger starts the default startup wizard (the parent walkthrough) for a new
 * account, once, on the first parent surface it reaches.
 *
 * Signup signs the person in before it writes their users/{uid} document, so the profile is
 * watched rather than read once: a single read right after signup found no document and gave up,
 * and the tour only appeared after a later full page load, typically on entering child mode.
 * The tour also waits while a child is selected or a child surface is showing
 * (see shouldStartStartupWizard).
 *
 * When the wizard closes (completed or dismissed), the profile is marked so it never starts again.
 */
function hasStoredWizard(): boolean {
  try {
    return !!sessionStorage.getItem('activeWizard');
  } catch {
    return false;
  }
}

export function StartupWizardTrigger() {
  const { user, loading: userLoading } = useUser();
  const firestore = useFirestore();
  const pathname = usePathname();
  const { activeWizard, activeChildId, startWizard } = useAppContext();

  const uid = !userLoading && user ? user.uid : null;
  const [profile, setProfile] = useState<{ uid: string; exists: boolean; completed: boolean } | null>(null);
  const startedForUidRef = useRef<string | null>(null);
  const startingRef = useRef(false);
  const startupWizardIdRef = useRef<string | null>(null);
  const wasShowingStartupWizard = useRef(false);

  // Watch the profile until it exists; signup creates it a moment after sign-in.
  useEffect(() => {
    if (!firestore || !uid) {
      setProfile(null);
      return;
    }
    return onSnapshot(
      doc(firestore, 'users', uid),
      (snap) => {
        const data = snap.exists() ? (snap.data() as UserProfile) : null;
        setProfile({ uid, exists: !!data, completed: !!data?.hasCompletedStartupWizard });
      },
      (error) => console.error('[StartupWizardTrigger] Error watching profile:', error),
    );
  }, [firestore, uid]);

  useEffect(() => {
    if (!firestore || !uid || !profile || profile.uid !== uid) return;
    if (startedForUidRef.current === uid || startingRef.current) return;
    const ready = shouldStartStartupWizard({
      pathname,
      profileExists: profile.exists,
      hasCompletedStartupWizard: profile.completed,
      activeChildId,
      // sessionStorage too: a tour restored after a reload may not be in the context yet.
      wizardRunning: !!activeWizard || hasStoredWizard(),
    });
    if (!ready) return;

    startingRef.current = true;
    (async () => {
      try {
        const wizardsSnapshot = await getDocs(
          query(
            collection(firestore, 'helpWizards'),
            where('isDefaultStartup', '==', true),
            where('status', '==', 'live'),
            limit(1),
          ),
        );
        startedForUidRef.current = uid;
        if (wizardsSnapshot.empty) return; // No default startup wizard configured.

        const startupWizard = wizardsSnapshot.docs[0].data() as HelpWizard;
        startupWizardIdRef.current = startupWizard.id;
        console.debug('[StartupWizardTrigger] Starting default wizard for new user:', startupWizard.id);
        startWizard(startupWizard.id);
        wasShowingStartupWizard.current = true;
      } catch (error) {
        console.error('[StartupWizardTrigger] Error starting startup wizard:', error);
      } finally {
        startingRef.current = false;
      }
    })();
  }, [firestore, uid, profile, pathname, activeChildId, activeWizard, startWizard]);

  // When the wizard closes, mark the user as having completed it.
  useEffect(() => {
    if (!firestore || !user) return;
    if (wasShowingStartupWizard.current && !activeWizard) {
      console.debug('[StartupWizardTrigger] Startup wizard closed, marking user as completed');
      wasShowingStartupWizard.current = false;
      updateDoc(doc(firestore, 'users', user.uid), { hasCompletedStartupWizard: true }).catch((error) => {
        console.error('[StartupWizardTrigger] Error marking startup wizard as completed:', error);
      });
    }
  }, [activeWizard, firestore, user]);

  return null;
}
