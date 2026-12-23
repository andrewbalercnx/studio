
'use client';

import { useParentGuard } from '@/hooks/use-parent-guard';
import { useUser } from '@/firebase/auth/use-user';
import { useAppContext } from '@/hooks/use-app-context';
import { useEffect, useState, type ReactNode } from 'react';
import { syncPersonaCookie } from '@/lib/persona-client';
import { LoaderCircle } from 'lucide-react';

export function ParentGuard({ children }: { children: ReactNode }) {
  const { isParentGuardValidated, isGuardHydrated, showPinModal, handOverPending } = useParentGuard();
  const { user, loading: userLoading } = useUser();
  const { roleMode } = useAppContext();
  // The parent console is parent use, even on a device locked to a child in kids
  // mode: clear the child persona cookie before any parent page sends a request,
  // or parent-only routes refuse it as the child. Kids mode sets it again.
  const [personaCleared, setPersonaCleared] = useState(false);

  useEffect(() => {
    // Only trigger the PIN modal once the user is loaded AND the persisted
    // grace timestamp has hydrated — a hard reload inside the unexpired
    // window must NOT re-prompt (docs/testing/pin-guard.md §4).
    // A hand-over has just ended the guard and is leaving these pages: don't ask.
    if (!userLoading && user && isGuardHydrated && !isParentGuardValidated && !handOverPending) {
      showPinModal();
    }
  }, [isParentGuardValidated, isGuardHydrated, showPinModal, userLoading, user, handOverPending]);

  useEffect(() => {
    if (!user || !isParentGuardValidated || personaCleared) return;
    let live = true;
    void syncPersonaCookie(user, null).then(() => {
      if (live) setPersonaCleared(true);
    });
    return () => {
      live = false;
    };
  }, [user, isParentGuardValidated, personaCleared]);

  // Show loading state while user is being loaded
  if (userLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-center p-8">
          <LoaderCircle className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  // If not authenticated, redirect will happen via other guards
  if (!user) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-center p-8">
          <p className="text-muted-foreground">Please sign in to continue.</p>
        </div>
      </div>
    );
  }

  // Show waiting state while PIN modal is being shown
  if (!isParentGuardValidated || !personaCleared) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-center p-8">
          <p className="text-muted-foreground">Verifying parent access...</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

    