'use client';

/**
 * A child's home in the one child app: their picture and name, then three big cards. "My stories"
 * and "My books" show how many there are, counted on the server (`GET /api/library/summary`, the
 * way the lists count them), and each card is the link to its list. "Not {name}?" goes back to
 * Who's reading, which needs no PIN.
 */
import { Illustrated } from '@/components/phase0/theme';
import { StoryStage } from '@/components/phase0/story-stage';
import { use, useContext } from 'react';
import Link from 'next/link';
import { BookOpen, Library, LoaderCircle, Sparkles } from 'lucide-react';
import { useUser } from '@/firebase/auth/use-user';
import { useAppContext } from '@/hooks/use-app-context';
import { plural, useLibrarySummary } from '@/hooks/use-library-summary';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { HomeCard } from '@/components/child/home-card';



export default function ChildHomePage({ params }: { params: Promise<{ childId: string }> }) {
  const illustrated = useContext(Illustrated);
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

  if (!activeChildProfile || (illustrated && activeChildProfile.id !== childId)) {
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
  if (illustrated) {
    const base = `/child/${childId}`;
    const link = 'flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 font-bold shadow-md';
    return (
      <StoryStage turns={[]}>
        <div className="min-h-screen flex flex-col items-center justify-center gap-5 p-4 text-center text-ink">
          <h1 className="rounded-full bg-cream px-5 py-2 font-kid text-3xl font-bold">Hi, {name}!</h1>
          <div aria-hidden="true" className="sp-home-art flex flex-col items-center">
            <Avatar className="h-36 w-36 shadow-xl">
              {activeChildProfile.likeness.avatar && <AvatarImage src={activeChildProfile.likeness.avatar} alt="" />}
              <AvatarFallback className="bg-sun text-4xl font-bold">{name.charAt(0)}</AvatarFallback>
            </Avatar>
            <img src="/phase0/pages.svg" alt="" className="relative -mt-9 w-72 max-w-full drop-shadow-lg" />
          </div>
          <Link href={base + '/create'} data-testid="home-new-story" data-wiz-target="child-new-story"
            className="flex items-center gap-2 rounded-full border-b-4 border-amber-600 bg-amber-300 px-5 py-4 font-kid text-xl font-bold shadow-lg">
            <Sparkles aria-hidden /> Make a new story
          </Link>
          <nav aria-label="My library" className="flex flex-wrap justify-center gap-3">
            <Link className={link} href={base + '/create#friends'} data-testid="home-friends">My friends</Link>
            <Link className={link} href={base + '/books'} data-testid="home-my-books" data-wiz-target="child-my-books">
              <BookOpen aria-hidden /> My books {summary && `(${counts.books})`}
            </Link>
            <Link className={link} href={base + '/stories'} data-testid="home-my-stories" data-wiz-target="child-my-stories">
              <Library aria-hidden /> My stories {summary && `(${counts.stories})`}
            </Link>
          </nav>
          <Link className="rounded-full bg-cream px-4 py-3 underline" href="/child" data-testid="not-me">Not {name}?</Link>
        </div>
      </StoryStage>
    );
  }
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
