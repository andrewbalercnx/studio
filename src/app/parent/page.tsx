'use client';

/**
 * The parent home, built on the parent's jobs: what is waiting for them, their children (each
 * with one suggested next step), the newest books with their next action, and the plan line.
 * Everything on it is decided by `GET /api/parent/home`; this page only renders it. A family with
 * no children goes straight to the guided setup.
 */
import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BookOpen, LoaderCircle, Plus, Sparkles } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { UndoBanner } from '@/components/shared/DeleteWithUndo';
import { useToast } from '@/hooks/use-toast';
import { useHandOver } from '@/hooks/use-hand-over';
import { useParentGuard } from '@/hooks/use-parent-guard';
import { plural } from '@/hooks/use-library-summary';
import { api, type ParentHome, type ParentHomeBook, type ParentHomeChild, type ParentHomeSuggestionKind } from '@/lib/api';

/** Where each suggestion is done: a section of the child's page. */
const SUGGESTION_SECTION: Record<ParentHomeSuggestionKind, string> = {
  add_age: 'child-about',
  add_likes: 'child-about',
  add_description: 'child-about',
  add_photo: 'child-looks',
  add_friend: 'child-world',
  record_voice: 'child-reading',
};

const BOOK_ACTION: Record<ParentHomeBook['action'], { label: string; href: (book: ParentHomeBook) => string }> = {
  read: { label: 'Open', href: (b) => `/parent/books/${b.id}` },
  fix_pictures: { label: 'Draw again', href: (b) => `/parent/books/${b.id}` },
  check: { label: 'Read and check', href: (b) => `/parent/books/${b.id}` },
  print: { label: 'Print', href: (b) => `/books/${b.id}/order` },
  order_details: { label: 'Order', href: () => '/parent/orders' },
};

export default function ParentHomePage() {
  // useSearchParams needs a Suspense boundary for the static build.
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}

function Home() {
  const router = useRouter();
  const params = useSearchParams();
  const removed = params.get('removed');
  const { toast } = useToast();
  const { isParentGuardValidated } = useParentGuard();
  const [home, setHome] = useState<ParentHome | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setHome(await api.parent.home());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    if (isParentGuardValidated) void load();
  }, [isParentGuardValidated, load]);

  // A new family starts with the guided setup.
  useEffect(() => {
    if (home && home.children.length === 0 && !removed) router.replace('/parent/setup');
  }, [home, removed, router]);

  const notNow = async (child: ParentHomeChild) => {
    if (!child.suggestion) return;
    try {
      setHome(await api.parent.dismissSuggestion(child.id, child.suggestion.kind));
    } catch (err) {
      toast({ title: 'That did not work', description: err instanceof Error ? err.message : String(err), variant: 'destructive' });
    }
  };

  const declineAsk = async (askId: string) => {
    try {
      await api.asks.decline(askId);
      await load();
    } catch (err) {
      toast({ title: 'That did not work', description: err instanceof Error ? err.message : String(err), variant: 'destructive' });
    }
  };

  const undo = async (childId: string) => {
    try {
      await api.people.restore('child', childId);
      router.replace('/parent');
      await load();
    } catch (err) {
      toast({ title: 'Could not bring them back', description: err instanceof Error ? err.message : String(err), variant: 'destructive' });
    }
  };

  if (!isParentGuardValidated) return null; // The guard shows the PIN dialog.
  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center" data-testid="home-error">
        <p className="text-destructive">{error}</p>
        <Button variant="outline" onClick={() => void load()}>Try again</Button>
      </div>
    );
  }
  if (!home) return <div className="flex justify-center py-12"><LoaderCircle className="h-6 w-6 animate-spin" /></div>;

  return (
    <>
      <UndoBanner
        deletedItem={removed ? { id: removed, name: params.get('name') ?? 'The child', type: 'child' } : null}
        onUndo={undo}
        onDismiss={() => router.replace('/parent')}
      />
      <div className="mx-auto max-w-4xl space-y-8" data-testid="parent-home">
        {home.waiting.length > 0 && (
          <Card className="border-primary" data-testid="home-waiting">
            <CardHeader>
              <CardTitle className="text-xl">Waiting for you</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {home.waiting.map((item) =>
                item.kind === 'child_ask' ? (
                  <div key={item.askId} className="flex flex-wrap items-center justify-between gap-2" data-testid="home-ask">
                    <p>{item.text}</p>
                    <div className="flex gap-2">
                      {item.canGetMore && (
                        <Button asChild size="sm">
                          <Link href="/parent/plan">Get more {item.want}</Link>
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => declineAsk(item.askId)} data-testid="home-ask-not-now">
                        Not now
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div key={item.kind} className="flex flex-wrap items-center justify-between gap-2">
                    <p>{item.text}</p>
                    <p className="text-sm text-muted-foreground">Open a child below and choose Pause on their page.</p>
                  </div>
                )
              )}
            </CardContent>
          </Card>
        )}

        <section className="space-y-3" data-testid="home-children">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold">Your children</h1>
            <Button asChild variant="outline" size="sm">
              <Link href="/parent/setup"><Plus className="mr-2 h-4 w-4" /> Add a child</Link>
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {home.children.map((child) => (
              <ChildCard key={child.id} child={child} onNotNow={() => notNow(child)} />
            ))}
          </div>
        </section>

        <section className="space-y-3" data-testid="home-books">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold">Books</h2>
            <Link href="/parent/storybooks" className="text-sm text-link hover:underline">All books →</Link>
          </div>
          {home.books.length === 0 ? (
            <p className="text-muted-foreground">No books yet. Hand over to a child to make a story, then turn it into a book.</p>
          ) : (
            <div className="divide-y rounded-lg border">
              {home.books.map((book) => (
                <div key={book.id} className="flex flex-wrap items-center gap-3 p-3">
                  <BookOpen className="h-5 w-5 text-muted-foreground" />
                  <div className="flex-1">
                    <p className="font-medium">{book.title ?? 'Untitled book'}</p>
                    <p className="text-sm text-muted-foreground">
                      {book.childName ? `${book.childName} · ` : ''}{book.statusText}
                    </p>
                  </div>
                  <Button asChild size="sm" variant={book.action === 'print' || book.action === 'check' ? 'default' : 'outline'}>
                    <Link href={BOOK_ACTION[book.action].href(book)}>{BOOK_ACTION[book.action].label}</Link>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>

        <p className="text-sm text-muted-foreground" data-testid="home-plan">
          {home.plan.text}
          {home.plan.canGetMore && (
            <> · <Link href="/parent/plan" className="text-link hover:underline">Get more</Link></>
          )}
        </p>
      </div>
    </>
  );
}

function ChildCard({ child, onNotNow }: { child: ParentHomeChild; onNotNow: () => void }) {
  const { handOver: handOverTo } = useHandOver();
  const handOver = () => handOverTo(child.id);
  return (
    <Card data-testid={`home-child-${child.id}`}>
      <CardContent className="space-y-3 pt-6">
        <div className="flex items-center gap-3">
          <Link href={`/parent/children/${child.id}`} className="flex flex-1 items-center gap-3">
            <Avatar className="h-14 w-14">
              <AvatarImage src={child.avatar ?? undefined} alt={child.displayName} className="object-cover" />
              <AvatarFallback>{child.displayName.charAt(0)}</AvatarFallback>
            </Avatar>
            <div>
              <p className="flex items-center gap-2 text-lg font-semibold">
                {child.displayName} {child.paused && <Badge variant="outline">Paused</Badge>}
              </p>
              <p className="text-sm text-muted-foreground">{child.age !== null ? `${child.age} years old` : 'Age not set'}</p>
            </div>
          </Link>
          <Button size="sm" onClick={handOver}>
            <Sparkles className="mr-1 h-4 w-4" /> Hand over to {child.displayName}
          </Button>
        </div>
        <Link href={`/parent/storybooks/${child.id}`} className="inline-block text-sm text-link hover:underline">
          {plural(child.books, 'book', 'books')} →
        </Link>
        {child.suggestion && (
          <div className="rounded-md bg-muted/50 p-3 text-sm" data-testid={`home-suggestion-${child.id}`}>
            <p className="mb-2">{child.suggestion.text}</p>
            <div className="flex gap-2">
              <Button asChild size="sm">
                <Link href={`/parent/children/${child.id}#${SUGGESTION_SECTION[child.suggestion.kind]}`}>{child.suggestion.action}</Link>
              </Button>
              <Button size="sm" variant="ghost" onClick={onNotNow}>Not now</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
