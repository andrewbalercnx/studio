'use client';

/**
 * A child's Stories for a grown-up, inside the parent app: the same list the child sees
 * (`GET /api/stories?childId=`, newest first, hidden ones left out, status from the server), without
 * switching into the child app. A finished Story opens its parent page with its Books.
 */
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, ChevronRight, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useStoryList } from '@/hooks/use-stories';
import { usePerson } from '@/lib/people/use-people';
import { storyStatusLabel } from '@/lib/stories/types';

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) : '';
}

export default function ChildStoriesForParentPage() {
  const { childId } = useParams<{ childId: string }>();
  const { person: child } = usePerson('child', childId);
  const { stories, loading, error, reload } = useStoryList(childId);
  const name = child?.displayName ?? 'This child';

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href={`/parent/children/${childId}`}>
          <ArrowLeft className="mr-1 h-4 w-4" />
          {name}
        </Link>
      </Button>
      <h1 className="text-3xl font-bold">{name}&apos;s stories</h1>

      {loading ? (
        <div className="flex justify-center py-16">
          <LoaderCircle className="h-8 w-8 animate-spin text-link" />
        </div>
      ) : error ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-destructive">We couldn&apos;t load the stories.</p>
          <Button size="sm" variant="outline" onClick={reload}>Try again</Button>
        </div>
      ) : stories.length === 0 ? (
        <p className="text-muted-foreground">No stories yet. Hand over to {name} to make one.</p>
      ) : (
        <ul className="divide-y rounded-lg border bg-paper" data-testid="parent-story-list">
          {stories.map((story) => {
            const finished = story.status === 'complete';
            const row = (
              <>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{story.title ?? (finished ? 'Untitled story' : 'A story being made')}</p>
                  <p className="text-sm text-muted-foreground">
                    {storyStatusLabel(story.status)} · {when(story.updatedAt ?? story.createdAt)}
                  </p>
                </div>
                {finished && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
              </>
            );
            return (
              <li key={story.id}>
                {finished ? (
                  <Link href={`/story/${story.id}`} className="flex items-center gap-3 p-3 hover:bg-muted/40" data-testid="parent-story-row">
                    {row}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 p-3" data-testid="parent-story-row">{row}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
