import type { ReactNode } from 'react';
import { ServiceWorkerRegistration } from '@/components/pwa';

/**
 * The one child app (`/child`, `/child/{childId}/*`), also the installed app's start page. It keeps
 * the service worker for the installed app, and shows no install prompt: children don't install apps.
 */
export default function ChildLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ServiceWorkerRegistration />
      {children}
    </>
  );
}
