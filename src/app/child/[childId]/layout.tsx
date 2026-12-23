'use client';

/**
 * Every page of one child's app sits under this guard. Opening another child's pages while a
 * child is active needs the parent PIN (inside the PIN's grace window it goes straight through),
 * whether the child picked someone else on Who's reading or followed a link. With no child active
 * (a parent opening the app), the child in the address becomes the active one. Opening the app sets
 * the child's persona cookie again, since the parent pages clear it.
 */
import { use, useCallback, useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { Lock, LoaderCircle } from 'lucide-react';
import { useAppContext } from '@/hooks/use-app-context';
import { useParentGuard } from '@/hooks/use-parent-guard';
import { Button } from '@/components/ui/button';

export default function ChildAppLayout({ children, params }: { children: ReactNode; params: Promise<{ childId: string }> }) {
  const { childId } = use(params);
  const { activeChildId, activeChildHydrated, setActiveChildId, resyncPersona } = useAppContext();
  const { requestParentAccess, isGuardHydrated } = useParentGuard();
  const asked = useRef<string | null>(null);
  const synced = useRef<string | null>(null);

  const other = activeChildHydrated && activeChildId !== null && activeChildId !== childId;

  const askForPin = useCallback(() => {
    requestParentAccess(() => setActiveChildId(childId));
  }, [requestParentAccess, setActiveChildId, childId]);

  useEffect(() => {
    if (!activeChildHydrated) return;
    if (activeChildId === null) {
      setActiveChildId(childId);
      return;
    }
    // The parent pages clear the persona cookie but keep the active child: set it again here.
    if (activeChildId === childId && synced.current !== childId) {
      synced.current = childId;
      resyncPersona();
      return;
    }
    // Ask once per child in the address; the screen below offers to ask again.
    if (other && isGuardHydrated && asked.current !== childId) {
      asked.current = childId;
      askForPin();
    }
  }, [activeChildHydrated, activeChildId, childId, other, isGuardHydrated, setActiveChildId, resyncPersona, askForPin]);

  if (!activeChildHydrated || activeChildId === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream">
        <LoaderCircle className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  if (other) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-cream p-4 text-center" data-testid="switch-child-locked">
        <Lock className="h-12 w-12 text-sun-text" />
        <h1 className="text-2xl font-bold text-ink">A grown-up needs to say yes to switch.</h1>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button onClick={askForPin}>Grown-up: enter PIN</Button>
          <Button asChild variant="outline">
            <Link href={`/child/${activeChildId}`}>Go back</Link>
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
