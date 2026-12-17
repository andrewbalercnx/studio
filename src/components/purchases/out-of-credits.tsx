'use client';

/**
 * Where a costly AI action (new avatar, dance, likeness refresh, photo change, new
 * character, read-aloud, voice preview or clone) is refused because the family's AI
 * credits ran out (402 `ENTITLEMENT_LIMIT`, `src/server/entitlements/ai-meter.ts`):
 * a toast that says so, with "Get more" to the Plan page while `purchasing` is on. A premium
 * feature the plan does not include (402 `PLAN_FEATURE`: voice clone, dancing avatar) gets the
 * same toast, saying it comes with a paid plan, with "See plans".
 */
import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ToastAction } from '@/components/ui/toast';
import { useFeatureFlag } from '@/hooks/use-feature-flag';
import { useToast } from '@/hooks/use-toast';
import { StoryPicApiError } from '@/lib/api';

/** True for the API's "not enough left on the plan" refusal. */
export function isOutOfCredits(error: unknown): boolean {
  return error instanceof StoryPicApiError && (error.code === 'ENTITLEMENT_LIMIT' || error.code === 'PLAN_FEATURE');
}

/**
 * For routes that answer `{ ok: false, errorMessage, code }` rather than the API client's
 * envelope: the error to throw, so `isOutOfCredits` recognises it.
 */
export function speechRouteError(response: Response, body: { errorMessage?: string; code?: string }, fallback: string): Error {
  return new StoryPicApiError(body.errorMessage || fallback, body.code ?? 'FAILED', response.status);
}

/**
 * Returns a handler: given an error, shows the out-of-credits toast and answers true,
 * or answers false for any other error so the caller shows its own message.
 */
export function useOutOfCreditsToast(): (error: unknown) => boolean {
  const { toast } = useToast();
  const router = useRouter();
  const purchasing = useFeatureFlag('purchasing');
  return useCallback(
    (error: unknown) => {
      if (!isOutOfCredits(error)) return false;
      const feature = (error as StoryPicApiError).code === 'PLAN_FEATURE';
      toast({
        title: feature ? 'Part of a paid plan' : 'Out of AI credits',
        description: (error as Error).message,
        variant: 'destructive',
        action: purchasing.enabled ? (
          <ToastAction altText={feature ? 'See plans' : 'Get more AI credits'} onClick={() => router.push('/parent/plan')}>
            {feature ? 'See plans' : 'Get more'}
          </ToastAction>
        ) : undefined,
      });
      return true;
    },
    [toast, router, purchasing.enabled]
  );
}
