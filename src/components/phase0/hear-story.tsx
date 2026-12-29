'use client';

import { Volume2, Square } from 'lucide-react';
import { useTurnVoice } from '@/hooks/use-turn-voice';
import { Button } from '@/components/ui/button';

/** Optional, child-initiated replay. Never start speaking over the next turn. */
export function HearStory({ text }: { text: string }) {
  const { say, speaking, stop } = useTurnVoice();
  return (
    <Button type="button" variant="outline" onClick={() => speaking ? stop() : say('replay', text, null)}>
      {speaking ? <Square aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
      {speaking ? 'Stop' : 'Read to me'}
    </Button>
  );
}
