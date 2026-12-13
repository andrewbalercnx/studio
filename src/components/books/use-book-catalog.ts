'use client';

import { useEffect, useState } from 'react';
import { authFetch } from '@/lib/auth-fetch';
import type { BookStyleChoice } from '@/lib/api';

/** A Form as the chooser shows it (`GET /api/storyOutputTypes`: live Forms only). */
export type FormOption = {
  id: string;
  name?: string;
  childFacingLabel?: string;
  shortDescription?: string;
  layoutHints?: { pageCount?: number };
};

/**
 * Forms and Styles the child can choose from, from the catalogue routes. The
 * Styles come already filtered to the child's age, the family's own first
 * (`GET /api/book-styles?childId=`).
 */
export function useBookCatalog(childId: string | null) {
  const [forms, setForms] = useState<FormOption[]>([]);
  const [styles, setStyles] = useState<BookStyleChoice[]>([]);
  const [familyCount, setFamilyCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [formsResponse, stylesResponse] = await Promise.all([
          authFetch('/api/storyOutputTypes'),
          authFetch(`/api/book-styles${childId ? `?childId=${encodeURIComponent(childId)}` : ''}`),
        ]);
        const [formsData, stylesData] = await Promise.all([formsResponse.json(), stylesResponse.json()]);
        if (!formsResponse.ok || !stylesResponse.ok) throw new Error('catalogue request failed');
        if (cancelled) return;
        setForms(formsData.outputTypes ?? []);
        setStyles(stylesData.data?.styles ?? []);
        setFamilyCount(stylesData.data?.familyCount ?? 0);
      } catch (err) {
        console.error('[useBookCatalog] Failed to load forms and styles', err);
        if (!cancelled) setError("We couldn't load the book choices.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [childId]);

  return { forms, styles, familyCount, loading, error };
}
