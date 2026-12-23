'use client';

/**
 * "Ask a grown-up": what a child sees when the plan has no stories or books left. No price and no
 * link to buy: one button sends the ask (`POST /api/asks`) to the parent home, and the screen says
 * what happened. The server decides: `open` (asked), `declined` (the grown-up said "Not now"
 * today) or `not_needed` (there are some left after all, so the child can try again).
 */
import { useState } from 'react';
import { Hand, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api, type AskKind, type AskView } from '@/lib/api';

const SAID: Record<AskView['status'], string> = {
  open: 'We told your grown-up. They will look soon!',
  declined: 'Your grown-up said maybe another day.',
  not_needed: 'Good news: you can make one now. Try again!',
};

export function AskGrownUp({ childId, kind }: { childId: string; kind: AskKind }) {
  const [state, setState] = useState<AskView['status'] | 'failed' | null>(null);
  const [sending, setSending] = useState(false);

  const ask = async () => {
    setSending(true);
    try {
      setState((await api.asks.create(childId, kind)).status);
    } catch {
      setState('failed');
    } finally {
      setSending(false);
    }
  };

  if (state && state !== 'failed') {
    return (
      <p className="text-lg font-medium text-ink" role="status" data-testid="ask-grown-up-said">
        {SAID[state]}
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <Button className="w-full bg-primary hover:bg-amber-edge text-primary-foreground" onClick={ask} disabled={sending} data-testid="ask-grown-up">
        {sending ? <LoaderCircle className="mr-2 h-5 w-5 animate-spin" /> : <Hand className="mr-2 h-5 w-5" />}
        Ask a grown-up
      </Button>
      {state === 'failed' && <p className="text-sm text-ink">That didn&apos;t work. Try again in a moment.</p>}
    </div>
  );
}
