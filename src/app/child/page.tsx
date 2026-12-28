'use client';
import { FamilyStage } from '@/components/phase0/story-stage';

/**
 * "Who's reading?": the way into the one child app. Every child of the family is a big picture
 * button; picking one makes them the active child (persona cookie and all) and opens their home.
 * With a child already active, picking another child needs the parent PIN (inside the PIN's grace
 * window it goes straight through); the guard in `[childId]/layout.tsx` asks the same for a link.
 * The old `/kids/*` routes redirect here.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LoaderCircle, Lock } from 'lucide-react';
import { useUser } from '@/firebase/auth/use-user';
import { useAppContext } from '@/hooks/use-app-context';
import { useParentGuard } from '@/hooks/use-parent-guard';
import { useChildren } from '@/lib/people/use-people';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';

export default function WhosReadingPage() {
  const router = useRouter();
  const { user, loading: userLoading } = useUser();
  const { activeChildId, setActiveChildId } = useAppContext();
  const { requestParentAccess } = useParentGuard();
  const { items: children, loading } = useChildren();

  if (userLoading || (user && loading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream">
        <LoaderCircle className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-cream p-4 text-center">
        <h1 className="text-2xl font-bold text-ink">Welcome to StoryPic!</h1>
        <p className="text-sun-text">A grown-up needs to sign in first.</p>
        <Button asChild size="lg">
          <Link href="/login">Grown-up sign in</Link>
        </Button>
      </div>
    );
  }

  const open = (childId: string) => {
    setActiveChildId(childId);
    router.push(`/child/${childId}`);
  };
  const choose = (childId: string) => {
    if (activeChildId && activeChildId !== childId) requestParentAccess(() => open(childId));
    else open(childId);
  };

  return (
    <FamilyStage>
    <div className="min-h-screen bg-cream px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-8 text-center">
        <h1 className="font-kid text-4xl font-bold text-ink">Who&apos;s reading?</h1>
        {children.length === 0 ? (
          <div className="space-y-4">
            <p className="text-sun-text">A grown-up needs to add a child first.</p>
            <Button asChild>
              <Link href="/parent/setup">Add a child</Link>
            </Button>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3">
            {children.map((child) => (
              <li key={child.id}>
                <button
                  type="button"
                  data-testid="whos-reading-child"
                  aria-current={child.id === activeChildId ? 'true' : undefined}
                  onClick={() => choose(child.id)}
                  className="flex w-full flex-col items-center gap-3 rounded-3xl p-4 transition-transform hover:bg-sun-tint active:scale-95"
                >
                  <Avatar className="h-28 w-28 border-4 border-white shadow-lg">
                    {child.likeness.avatar ? <AvatarImage src={child.likeness.avatar} alt="" /> : null}
                    <AvatarFallback className="bg-sun text-4xl font-bold text-ink">{child.displayName.charAt(0).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <span className="flex items-center gap-1 text-xl font-bold text-ink">
                    {child.displayName}
                    {activeChildId && activeChildId !== child.id ? <Lock className="h-4 w-4 text-sun-text" aria-label="needs a grown-up" /> : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
    </FamilyStage>
  );
}
