'use client';

import { use } from 'react';
import { useRouter } from 'next/navigation';
import { BookChooser } from '@/components/books';
import { OnboardingTipTrigger } from '@/components/onboarding/onboarding-tip-trigger';

/**
 * Web child shell: the child picks a Form and a Style for a finished story.
 * The Book is created on the server (`POST /api/books`, which charges the
 * book allowance and starts the pipeline); the child then watches it at
 * `/child/{childId}/book/{bookId}`.
 */
export default function CreateBookPage({ params }: { params: Promise<{ childId: string; storyId: string }> }) {
  const { childId, storyId } = use(params);
  const router = useRouter();

  return (
    <div className="min-h-screen bg-cream">
      <OnboardingTipTrigger tipId="artGeneration" wizardId="tip-first-art" />
      <BookChooser
        storyId={storyId}
        childId={childId}
        onCreated={(bookId) => router.replace(`/child/${childId}/book/${bookId}`)}
        onExit={() => router.push(`/child/${childId}/stories`)}
      />
    </div>
  );
}
