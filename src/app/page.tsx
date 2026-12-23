'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LoaderCircle } from 'lucide-react';
import { useUser } from '@/firebase/auth/use-user';
import { WelcomeLanding } from '@/components/welcome/welcome-landing';

/**
 * The site root. Signed-out visitors see the public welcome page. Signed in, admins go to the admin
 * dashboard and everyone else to the child app's "Who's reading?" (`/child`), the one place a child
 * is chosen.
 */
export default function HomePage() {
  const { user, loading: userLoading, idTokenResult } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (userLoading || !user || !idTokenResult) return;
    router.replace(idTokenResult.claims?.isAdmin ? '/admin' : '/child');
  }, [user, userLoading, idTokenResult, router]);

  if (!userLoading && !user) return <WelcomeLanding />;

  return (
    <div className="h-screen w-screen flex items-center justify-center">
      <LoaderCircle className="h-12 w-12 animate-spin text-link" />
    </div>
  );
}
