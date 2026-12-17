'use client';

/**
 * The family's children: one card each, opening that child's page, and "Add a child", which runs
 * the guided setup. A family with no children goes straight to the setup. Everything about a
 * child is changed on their own page (`/parent/children/{childId}`).
 */
import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { LoaderCircle, Plus, Sparkles } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { UndoBanner } from '@/components/shared/DeleteWithUndo';
import { useToast } from '@/hooks/use-toast';
import { useAppContext } from '@/hooks/use-app-context';
import { plural, useLibrarySummary } from '@/hooks/use-library-summary';
import { useChildren } from '@/lib/people/use-people';
import { api } from '@/lib/api';
import { birthdayText } from '@/components/parent/child/parts';

export default function ChildrenPage() {
  // useSearchParams needs a Suspense boundary for the static build.
  return (
    <Suspense>
      <Children />
    </Suspense>
  );
}

function Children() {
  const router = useRouter();
  const params = useSearchParams();
  const removed = params.get('removed');
  const { toast } = useToast();
  const { setActiveChildId } = useAppContext();
  const { items: children, loading, error, reload } = useChildren();
  const { summary, forChild } = useLibrarySummary();
  const childSlots = summary?.childSlots ?? null;

  // A new family starts with the guided setup.
  useEffect(() => {
    if (!loading && !error && children.length === 0 && !removed) router.replace('/parent/setup');
  }, [loading, error, children.length, removed, router]);

  const undo = async (childId: string) => {
    try {
      await api.people.restore('child', childId);
      await reload();
      router.replace('/parent/children');
    } catch (err) {
      toast({ title: 'Could not bring them back', description: err instanceof Error ? err.message : String(err), variant: 'destructive' });
    }
  };

  if (loading) {
    return <div className="flex justify-center py-12"><LoaderCircle className="h-6 w-6 animate-spin" /></div>;
  }
  if (error) {
    return <p className="py-8 text-center text-destructive">{error}</p>;
  }

  return (
    <>
      <UndoBanner
        deletedItem={removed ? { id: removed, name: params.get('name') ?? 'The child', type: 'child' } : null}
        onUndo={undo}
        onDismiss={() => router.replace('/parent/children')}
      />
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">Your children</h1>
          <Button asChild>
            <Link href="/parent/setup"><Plus className="mr-2 h-4 w-4" /> Add a child</Link>
          </Button>
        </div>
        {childSlots && (
          <p className="text-sm text-muted-foreground" data-testid="child-slots">
            {childSlots.active} of {plural(childSlots.limit, 'child', 'children')} active on your plan.
            {childSlots.active > childSlots.limit && ' Pause a child on their page so the others can keep making stories.'}
          </p>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {children.map((child) => (
            <Card key={child.id} data-testid={`child-card-${child.id}`}>
              <CardContent className="flex items-center gap-4 pt-6">
                <Link href={`/parent/children/${child.id}`} className="flex flex-1 items-center gap-4">
                  <Avatar className="h-16 w-16">
                    <AvatarImage src={child.likeness.avatar ?? undefined} alt={child.displayName} className="object-cover" />
                    <AvatarFallback>{child.displayName.charAt(0)}</AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="flex items-center gap-2 text-lg font-semibold">
                      {child.displayName} {child.paused && <Badge variant="outline">Paused</Badge>}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {birthdayText(child.dateOfBirth) ?? 'Add their age'} · {plural(forChild(child.id).books, 'book', 'books')}
                    </p>
                  </div>
                </Link>
                <Button
                  size="sm"
                  onClick={() => {
                    setActiveChildId(child.id);
                    router.push(`/child/${child.id}`);
                  }}
                  aria-label={`Hand over to ${child.displayName}`}
                >
                  <Sparkles className="h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}
