'use client';

/**
 * The parent app's four tabs, along the bottom of every parent page: Home, Books, Orders, Account.
 * Children are on Home. Each tab owns the pages beneath it, so a child's page lights Home and the
 * Plan page lights Account.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Home, Package, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ParentTab = 'home' | 'books' | 'orders' | 'account';

const TABS: { id: ParentTab; label: string; href: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', href: '/parent', icon: Home },
  { id: 'books', label: 'Books', href: '/parent/storybooks', icon: BookOpen },
  { id: 'orders', label: 'Orders', href: '/parent/orders', icon: Package },
  { id: 'account', label: 'Account', href: '/parent/account', icon: UserRound },
];

/** The tab a parent path belongs to. Pure. */
export function tabFor(pathname: string): ParentTab {
  if (pathname.startsWith('/parent/storybooks') || pathname.startsWith('/parent/books')) return 'books';
  if (pathname.startsWith('/parent/orders')) return 'orders';
  if (['/parent/account', '/parent/plan', '/parent/settings', '/parent/styles'].some((p) => pathname.startsWith(p))) return 'account';
  return 'home';
}

export function ParentTabs() {
  const active = tabFor(usePathname() ?? '/parent');
  return (
    <nav aria-label="Parent" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur" data-testid="parent-tabs">
      <ul className="mx-auto grid max-w-xl grid-cols-4">
        {TABS.map(({ id, label, href, icon: Icon }) => (
          <li key={id}>
            <Link
              href={href}
              aria-current={active === id ? 'page' : undefined}
              data-testid={`parent-tab-${id}`}
              className={cn(
                'flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium',
                active === id ? 'text-ink' : 'text-muted-foreground hover:text-ink'
              )}
            >
              <Icon className={cn('h-5 w-5', active === id && 'text-amber-edge')} aria-hidden />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
