'use client';

/**
 * The Stories a child put away with their ✕ (GET /api/stories/hidden). Only a
 * grown-up sees them: "Give back" returns one to the child's My Stories, where
 * they carry on from where they stopped; "Delete" removes it for good.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, LoaderCircle, Trash2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { usePerson } from '@/lib/people/use-people';
import { api, type HiddenStoryView } from '@/lib/api';

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) : '';
}

function nameOf(story: HiddenStoryView): string {
  return story.title ?? (story.status === 'failed' ? 'A story that got stuck' : 'A story being made');
}

export default function HiddenStoriesPage() {
  const { childId } = useParams<{ childId: string }>();
  const { person: child } = usePerson('child', childId);
  const { toast } = useToast();
  const [stories, setStories] = useState<HiddenStoryView[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<HiddenStoryView | null>(null);

  const load = useCallback(async () => {
    try {
      setStories(await api.stories.listHidden(childId));
    } catch (err) {
      console.error('[HiddenStories] load failed', err);
      setStories([]);
      toast({ title: 'Could not load the hidden stories', variant: 'destructive' });
    }
  }, [childId, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (story: HiddenStoryView, action: 'unhide' | 'remove') => {
    setBusy(story.id);
    try {
      await (action === 'unhide' ? api.stories.unhide(story.id) : api.stories.remove(story.id));
      setStories((list) => (list ?? []).filter((s) => s.id !== story.id));
      toast({ title: action === 'unhide' ? `Back in ${child?.displayName ?? 'their'}’s stories` : 'Story deleted' });
    } catch (err) {
      console.error('[HiddenStories] action failed', err);
      toast({ title: action === 'unhide' ? 'Could not give it back' : 'Could not delete it', variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const name = child?.displayName ?? 'Your child';
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href={`/parent/children/${childId}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="h-4 w-4" /> {name}
      </Link>
      <div>
        <h1 className="text-2xl font-bold">Stories {name} put away</h1>
        <p className="text-muted-foreground">{name} doesn’t see these. Give one back and {name} carries on where they stopped.</p>
      </div>

      {stories === null ? (
        <LoaderCircle className="h-6 w-6 animate-spin text-muted-foreground" />
      ) : stories.length === 0 ? (
        <p className="text-muted-foreground" data-testid="hidden-stories-empty">No hidden stories.</p>
      ) : (
        <ul className="space-y-3">
          {stories.map((story) => (
            <li key={story.id} data-testid="hidden-story">
              <Card>
                <CardContent className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{nameOf(story)}</p>
                    <p className="text-sm text-muted-foreground">
                      {story.turnCount} {story.turnCount === 1 ? 'turn' : 'turns'} · put away {when(story.hiddenAt)}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" disabled={busy === story.id} onClick={() => act(story, 'unhide')} data-testid="hidden-story-unhide">
                    <Undo2 className="mr-1 h-4 w-4" /> Give back
                  </Button>
                  <Button variant="ghost" size="sm" className="text-destructive" disabled={busy === story.id} onClick={() => setDeleting(story)} data-testid="hidden-story-delete">
                    <Trash2 className="mr-1 h-4 w-4" /> Delete
                  </Button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting ? nameOf(deleting) : ''}”?</AlertDialogTitle>
            <AlertDialogDescription>The story and its turns are deleted for good. Characters it made that {name} didn’t keep go too.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              data-testid="hidden-story-delete-confirm"
              onClick={() => {
                if (deleting) void act(deleting, 'remove');
                setDeleting(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
