'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAppContext } from './use-app-context';
import { useParentGuard } from './use-parent-guard';

/**
 * The two ways from the parent pages into a child's app (issue #180):
 *
 * - `handOver`: the device goes to the child. The PIN's grace window ends at once, so the lock in the
 *   child's app always asks for the PIN.
 * - `seeAs`: the parent looks at the child's app themselves. The grace window stays, so within it
 *   the lock goes straight back to the parent home.
 */
export function useHandOver() {
  const router = useRouter();
  const { setActiveChildId } = useAppContext();
  const { beginHandOver } = useParentGuard();

  const handOver = useCallback((childId: string) => {
    beginHandOver();
    setActiveChildId(childId);
    router.push(`/child/${childId}`);
  }, [beginHandOver, setActiveChildId, router]);

  const seeAs = useCallback((childId: string) => {
    setActiveChildId(childId);
    router.push(`/child/${childId}`);
  }, [setActiveChildId, router]);

  return { handOver, seeAs };
}
