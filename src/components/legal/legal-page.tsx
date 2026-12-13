import type { ReactNode } from 'react';
import Link from 'next/link';

/**
 * Shared frame for the Terms and Privacy pages: title, version, last-updated
 * date, the draft notice while the text is proposed, and readable prose.
 */
export function LegalPage({
  title,
  version,
  updated,
  draft,
  children,
}: {
  title: string;
  /** Stored with what a family agreed to, so a later change does not alter it. */
  version: string;
  updated: string;
  /** True until the text is approved; shows a notice at the top. */
  draft: boolean;
  children: ReactNode;
}) {
  return (
    <article className="container mx-auto max-w-3xl space-y-6 px-4 py-10 text-[15px] leading-relaxed [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:font-semibold [&_li]:mt-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mt-3 [&_ul]:list-disc [&_ul]:pl-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="text-sm text-muted-foreground">
          Last updated {updated} · version {version}
        </p>
      </header>
      {draft && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="note">
          This is proposed text and has not yet been reviewed. It may change before it takes effect.
        </p>
      )}
      {children}
      <footer className="border-t pt-4 text-sm text-muted-foreground">
        <Link href="/terms" className="underline">
          Terms
        </Link>{' '}
        ·{' '}
        <Link href="/privacy" className="underline">
          Privacy
        </Link>{' '}
        ·{' '}
        <Link href="/report-content" className="underline">
          Report content
        </Link>
      </footer>
    </article>
  );
}
