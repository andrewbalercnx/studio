import Link from 'next/link';
import { cn } from '@/lib/utils';

export function HomeCard({
  href,
  icon,
  tint,
  title,
  line,
  testId,
  wizTarget,
  onPreview,
}: {
  href: string;
  icon: React.ReactNode;
  tint: string;
  title: string;
  line: string;
  testId: string;
  wizTarget?: string;
  onPreview?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={
        onPreview
          ? (event) => {
              event.preventDefault();
              onPreview();
            }
          : undefined
      }
      data-testid={testId}
      data-wiz-target={wizTarget}
      className="flex items-center gap-4 rounded-3xl border-2 border-sun-line bg-white p-5 transition-all hover:border-sun-edge hover:shadow-lg active:scale-98"
    >
      <span className={cn('flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-ink', tint)}>
        {icon}
      </span>
      <span className="flex-1">
        <span className="block text-xl font-bold text-ink">{title}</span>
        <span className="block text-sun-text">{line}</span>
      </span>
    </Link>
  );
}
