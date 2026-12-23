'use client';

/**
 * A child's home in the one child app: their picture and name, then three big cards. "My stories"
 * and "My books" show how many there are, counted on the server (`GET /api/library/summary`, the
 * way the lists count them), and each card is the link to its list. "Not {name}?" goes back to
 * Who's reading, which needs no PIN.
 */
import { use } from 'react';
import Link from 'next/link';
import { BookOpen, Library, LoaderCircle, Sparkles } from 'lucide-react';
import { useUser } from '@/firebase/auth/use-user';
import { useAppContext } from '@/hooks/use-app-context';
import { plural, useLibrarySummary } from '@/hooks/use-library-summary';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

function HomeCard({ href, icon, tint, title, line, testId, wizTarget }: { href: string; icon: React.ReactNode; tint: string; title: string; line: string; testId: string; wizTarget: string }) {
  return (
    <Link href={href} data-testid={testId} data-wiz-target={wizTarget} className="flex items-center gap-4 rounded-3xl border-2 border-sun-line bg-white p-5 transition-all hover:border-sun-edge hover:shadow-lg active:scale-98">
      <span className={cn('flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-ink', tint)}>{icon}</span>
      <span className="flex-1">
        <span className="block text-xl font-bold text-ink">{title}</span>
        <span className="block text-sun-text">{line}</span>
      </span>
    </Link>
  );
}

export default function ChildHomePage({ params }: { params: Promise<{ childId: string }> }) {
  const { childId } = use(params);
  const { user, loading: userLoading } = useUser();
  const { activeChildProfile, activeChildProfileLoading } = useAppContext();
  const { summary, forChild } = useLibrarySummary();


  if (userLoading || activeChildProfileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream">
        <LoaderCircle className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-cream p-4 text-center">
        <p className="text-sun-text">A grown-up needs to sign in again.</p>
        <Button asChild>
          <Link href="/login">Grown-up sign in</Link>
        </Button>
      </div>
    );
  }

  if (!activeChildProfile) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-cream p-4 text-center">
        <BookOpen className="h-12 w-12 text-sun-text" />
        <h1 className="text-2xl font-bold text-ink">We couldn&apos;t find you here.</h1>
        <Button asChild>
          <Link href="/child">Who&apos;s reading?</Link>
        </Button>
      </div>
    );
  }

  const counts = forChild(childId);
  const name = activeChildProfile.displayName;
  return (
    <div className="min-h-screen bg-cream px-4 py-8">
      <div className="mx-auto max-w-md space-y-6">
        <header className="flex flex-col items-center text-center">
          <Avatar className="h-24 w-24 border-4 border-white shadow-lg">
            {activeChildProfile.likeness.avatar ? <AvatarImage src={activeChildProfile.likeness.avatar} alt="" /> : null}
            <AvatarFallback className="bg-sun text-3xl font-bold text-ink">{name.charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          <h1 className="mt-3 font-kid text-3xl font-bold text-ink">Hi, {name}!</h1>
          <Link href="/child" className="mt-1 text-sm text-sun-text underline-offset-4 hover:underline" data-testid="not-me">
            Not {name}?
          </Link>
        </header>
        <HomeCard href={`/child/${childId}/create`} testId="home-new-story" wizTarget="child-new-story" tint="bg-primary" icon={<Sparkles className="h-8 w-8" />} title="New story" line="Start a new adventure!" />
        <HomeCard
          href={`/child/${childId}/stories`}
          testId="home-my-stories"
          wizTarget="child-my-stories"
          tint="bg-sky"
          icon={<Library className="h-8 w-8" />}
          title="My stories"
          line={summary ? `${plural(counts.stories, 'story', 'stories')} →` : 'My stories →'}
        />
        <HomeCard
          href={`/child/${childId}/books`}
          testId="home-my-books"
          wizTarget="child-my-books"
          tint="bg-leaf"
          icon={<BookOpen className="h-8 w-8" />}
          title="My books"
          line={summary ? `${plural(counts.books, 'book', 'books')} →` : 'My books →'}
        />
      </div>
    </div>
  );
}
