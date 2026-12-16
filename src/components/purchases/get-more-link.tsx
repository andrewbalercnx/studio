'use client';

/**
 * "Get more" at a plan limit: a link to the parent's Plan page, where top-ups
 * are sold. Shown only while the `purchasing` flag is on for the family; the
 * Plan page sits behind the parent PIN.
 */
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useFeatureFlag } from '@/hooks/use-feature-flag';

export function GetMoreLink({ label = 'Grown-ups: get more', className }: { label?: string; className?: string }) {
  const purchasing = useFeatureFlag('purchasing');
  if (!purchasing.enabled) return null;
  return (
    <Button asChild className={className ?? 'w-full bg-amber-500 hover:bg-amber-600'}>
      <Link href="/parent/plan">{label}</Link>
    </Button>
  );
}
