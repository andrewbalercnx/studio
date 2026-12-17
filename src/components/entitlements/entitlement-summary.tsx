'use client';

/**
 * Client surface for the entitlement roll-up (`GET /api/entitlements/summary`). Server-first: the
 * remaining counts are resolved on the server (child pool + family pool) so this only renders them.
 *
 * - `useEntitlementSummary(childId?)` — fetches the summary for the signed-in family (optionally a
 *   child scope). Re-fetches when `childId` changes or `refreshKey` bumps.
 * - `StoriesLeftBadge` — compact "N stories left" pill for the kids create screen.
 */

import { useEffect, useState } from 'react';
import { useUser } from '@/firebase/auth/use-user';
import type { EntitlementSummary } from '@/lib/types';
import { Sparkles } from 'lucide-react';

type SummaryState = {
  summary: EntitlementSummary | null;
  loading: boolean;
  error: boolean;
};

export function useEntitlementSummary(childId?: string, refreshKey?: unknown): SummaryState {
  const { user } = useUser();
  const [state, setState] = useState<SummaryState>({ summary: null, loading: true, error: false });

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setState({ summary: null, loading: false, error: false });
      return;
    }

    (async () => {
      setState((s) => ({ ...s, loading: true, error: false }));
      try {
        const token = await user.getIdToken();
        const qs = childId ? `?childId=${encodeURIComponent(childId)}` : '';
        const res = await fetch(`/api/entitlements/summary${qs}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok || !data?.ok) {
          setState({ summary: null, loading: false, error: true });
          return;
        }
        setState({
          summary: { story: data.story, storybook: data.storybook, aiCredits: data.aiCredits ?? null },
          loading: false,
          error: false,
        });
      } catch {
        if (!cancelled) setState({ summary: null, loading: false, error: true });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, childId, refreshKey]);

  return state;
}

/** Compact "N stories left" pill for the kids create screen (child-scoped). */
export function StoriesLeftBadge({ childId }: { childId?: string }) {
  const { summary, loading, error } = useEntitlementSummary(childId);

  if (loading || error || !summary) return null;

  const remaining = summary.story.remaining;
  const out = remaining <= 0;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold ${
        out ? 'bg-amber-100 text-amber-800' : 'bg-amber-50 text-amber-700'
      }`}
    >
      <Sparkles className="h-3.5 w-3.5" />
      {out ? 'No stories left' : `${remaining} ${remaining === 1 ? 'story' : 'stories'} left`}
    </span>
  );
}
