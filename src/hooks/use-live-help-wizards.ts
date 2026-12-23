'use client';

import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { useUser } from '@/firebase/auth/use-user';
import type { HelpWizard } from '@/lib/types';

/**
 * The live help tours this account may start, in their order: admins see every one, writers the
 * parent and writer ones, parents the parent ones. Read from `helpWizards` (all fetched and filtered
 * here, so no composite index is needed).
 */
export function useLiveHelpWizards(): HelpWizard[] {
  const firestore = useFirestore();
  const { idTokenResult } = useUser();
  const isAdmin = idTokenResult?.claims?.isAdmin === true;
  const isWriter = idTokenResult?.claims?.isWriter === true;
  const [wizards, setWizards] = useState<HelpWizard[]>([]);

  useEffect(() => {
    if (!firestore) return;
    return onSnapshot(
      collection(firestore, 'helpWizards'),
      (snapshot) => {
        setWizards(
          snapshot.docs
            .map((doc) => ({ ...doc.data(), id: doc.id }) as HelpWizard)
            .filter((w) => w.status === 'live')
            .filter((w) => {
              const role = w.role || 'parent';
              if (isAdmin) return true;
              if (isWriter) return role === 'parent' || role === 'writer';
              return role === 'parent';
            })
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        );
      },
      (error) => console.error('[useLiveHelpWizards] could not read help tours:', error)
    );
  }, [firestore, isAdmin, isWriter]);

  return wizards;
}
