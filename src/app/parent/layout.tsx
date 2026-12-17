'use client';

import { ReactNode } from 'react';
import { ParentGuard } from '@/components/parent/parent-guard';

/**
 * The parent area: behind the PIN guard, with no sidebar. The home (`/parent`) holds the parent's
 * jobs; Plan, Orders, picture styles and settings are in the Account menu in the header.
 */
export default function ParentLayout({ children }: { children: ReactNode }) {
  return (
    <ParentGuard>
      <div className="container mx-auto px-4 py-8">{children}</div>
    </ParentGuard>
  );
}
