'use client';

/**
 * The child's waiting animation: what plays while the storyteller writes the next question. The
 * parent picks from the ready-made ones, or the child's own dance on a paid plan
 * (`GET`/`PUT /api/children/{id}/waiting-animations`). Which one plays is decided on the server.
 */
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Check, LoaderCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useOutOfCreditsToast } from '@/components/purchases/out-of-credits';
import { useFeatureFlag } from '@/hooks/use-feature-flag';
import { api, type WaitingAnimationChoice, type WaitingAnimations } from '@/lib/api';

function Preview({ url, label }: { url: string; label: string }) {
  return /\.(mp4|webm)(\?|$)/i.test(url) || url.includes('.mp4') || url.includes('.webm') ? (
    <video src={url} className="h-20 w-20 rounded-full object-cover" autoPlay loop muted playsInline aria-label={label} />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={label} className="h-20 w-20 rounded-full object-cover" />
  );
}

export function WaitingAnimationPicker({ childId, name }: { childId: string; name: string }) {
  const [view, setView] = useState<WaitingAnimations | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const outOfCredits = useOutOfCreditsToast();
  const purchasing = useFeatureFlag('purchasing');

  useEffect(() => {
    let cancelled = false;
    api.people
      .waitingAnimations(childId)
      .then((v) => !cancelled && setView(v))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [childId]);

  const pick = useCallback(
    async (choice: WaitingAnimationChoice) => {
      if (busy) return;
      setBusy(choice.id);
      setError(null);
      try {
        setView(await api.people.setWaitingAnimation(childId, choice.id));
      } catch (e) {
        if (!outOfCredits(e)) setError(e instanceof Error ? e.message : 'Could not change it');
      } finally {
        setBusy(null);
      }
    },
    [busy, childId, outOfCredits]
  );

  if (!view) return error ? <p className="text-sm text-red-700">{error}</p> : <LoaderCircle className="h-5 w-5 animate-spin text-muted-foreground" />;
  if (view.choices.length === 0) return <p className="text-sm text-muted-foreground">{name} sees their picture while the next question is written.</p>;
  return (
    <div className="space-y-3" data-testid="waiting-animations">
      <p className="text-sm text-muted-foreground">This plays while the storyteller writes the next question.</p>
      <ul className="flex flex-wrap gap-4">
        {view.choices.map((choice) => {
          const playing = view.playing?.id === choice.id;
          return (
            <li key={choice.id}>
              <button
                type="button"
                onClick={() => pick(choice)}
                disabled={busy !== null}
                aria-pressed={playing}
                className={cn('flex w-24 flex-col items-center gap-1 rounded-lg border p-2 text-center text-xs', playing ? 'border-amber-500 bg-amber-50' : 'border-transparent hover:border-muted')}
                data-testid={`waiting-animation-${choice.id}`}
              >
                <span className="relative">
                  <Preview url={choice.url} label={choice.name} />
                  {playing && <Check className="absolute -right-1 -top-1 h-5 w-5 rounded-full bg-amber-500 p-0.5 text-white" />}
                  {busy === choice.id && <LoaderCircle className="absolute inset-0 m-auto h-6 w-6 animate-spin text-white" />}
                </span>
                <span>{choice.name}</span>
                {choice.isDefault && <Badge variant="secondary">Default</Badge>}
              </button>
            </li>
          );
        })}
      </ul>
      {view.ownLocked && purchasing.enabled && (
        <p className="text-sm text-muted-foreground">
          {name}’s own dancing avatar comes with a paid plan.{' '}
          <Link href="/parent/plan" className="underline">
            See plans →
          </Link>
        </p>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
