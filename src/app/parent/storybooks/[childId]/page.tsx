'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, BookOpen, Sparkles, User } from 'lucide-react';
import { usePerson } from '@/lib/people/use-people';
import { useHandOver } from '@/hooks/use-hand-over';
import { useParentGuard } from '@/hooks/use-parent-guard';
import { BookShelves } from '@/components/parent/book-shelves';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

/**
 * The Books tab for one child: their Books on the same three shelves (To check, Making, Ready),
 * from `GET /api/parent/books?childId=`.
 */
export default function ChildStorybooksPage() {
  const params = useParams();
  const childId = params.childId as string;
  const { isParentGuardValidated } = useParentGuard();
  const { handOver } = useHandOver();

  const { person: child } = usePerson('child', childId || null);

  // Empty-state CTA: hand the device to the child to start a story.
  const handleStartStory = useCallback(() => handOver(childId), [handOver, childId]);

  if (!isParentGuardValidated) return null;

  const childName = child?.displayName ?? '';

  return (
    <div className="container mx-auto p-4 sm:p-6 md:p-8 space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/parent/storybooks">
            <ArrowLeft className="mr-1 h-4 w-4" />
            All books
          </Link>
        </Button>
      </div>

      <div className="flex items-center gap-4">
        <Avatar className="h-12 w-12">
          <AvatarImage src={child?.likeness.avatar || undefined} alt={childName} />
          <AvatarFallback>{childName.charAt(0).toUpperCase() || <User className="h-6 w-6" />}</AvatarFallback>
        </Avatar>
        <div>
          <h1 className="text-3xl font-bold">{childName || 'Storybooks'}</h1>
        </div>
      </div>

      <BookShelves
        childId={childId}
        emptyAll={
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12 gap-4">
              <BookOpen className="h-12 w-12 text-muted-foreground" />
              <div className="text-center max-w-md">
                <p className="font-medium">No books yet</p>
                <p className="text-muted-foreground">
                  Make up a story with {childName || 'this child'}, pick a look, and the book will appear here.
                </p>
              </div>
              <Button onClick={handleStartStory}>
                <Sparkles className="mr-2 h-4 w-4" />
                Start a story{childName ? ` with ${childName}` : ''}
              </Button>
            </CardContent>
          </Card>
        }
      />
    </div>
  );
}
