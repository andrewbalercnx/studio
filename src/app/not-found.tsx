'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAppContext } from '@/hooks/use-app-context';
import { Button } from '@/components/ui/button';

/**
 * Root 404 page. Besides telling a person the page is gone, it records the missing path in the
 * app context, so a help wizard whose step points at a withdrawn route can say so and let the
 * person skip the step or end the tour, rather than pushing the route again.
 */
export default function NotFound() {
  const pathname = usePathname();
  const { setNotFoundPath } = useAppContext();

  useEffect(() => {
    setNotFoundPath(pathname);
    return () => setNotFoundPath(null);
  }, [pathname, setNotFoundPath]);

  return (
    <div className="container mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="text-muted-foreground">
        There is nothing at <span className="font-mono">{pathname}</span>. It may have moved or been
        removed.
      </p>
      <Button asChild>
        <Link href="/">Go to the home page</Link>
      </Button>
    </div>
  );
}
