'use client';

import { ReactNode } from 'react';
import { ParentGuard } from '@/components/parent/parent-guard';
import { ParentTabs } from '@/components/parent/parent-tabs';

/**
 * The parent app: behind the PIN guard, with four tabs along the bottom (Home, Books, Orders,
 * Account). Plan, picture styles, settings and sign out live under Account; there is no header menu.
 */
export default function ParentLayout({ children }: { children: ReactNode }) {
  return (
    <ParentGuard>
      <div className="container mx-auto px-4 pb-28 pt-8">{children}</div>
      <ParentTabs />
    </ParentGuard>
  );
}
