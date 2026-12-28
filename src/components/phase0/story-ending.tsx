'use client';

import { Companions } from './theme';
import { StillStory } from './story-stage';
import { ChildAvatarAnimation } from '@/components/child/child-avatar-animation';
import type { TurnDoc } from '@/lib/stories/types';
import { recapPages } from './recap';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { BookOpen } from 'lucide-react';
import './story-ending.css';

export function celebrationSeen(key: string) {
  try {
    return sessionStorage.getItem(key) === 'seen';
  } catch {
    return false;
  }
}

export type EndingProps = {
  turns: TurnDoc[];
  marker: string;
  avatar: string | null;
  animation: string | null;
  portraits: string[];
  name?: string | null;
  onContinue: () => void;
};

export function StoryEnding({ turns, marker, name, avatar, animation, portraits, onContinue }: EndingProps) {
  const pages = useMemo(() => recapPages(turns), [turns]);
  const [page, turn] = useState(-1);
  const current = pages[page];
  const still = useContext(StillStory);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    try {
      sessionStorage.setItem(marker, 'seen');
    } catch {
      // Storage can be disabled. The parent still guards this mount.
    }
  }, [marker, page]);
  if (current) {
    const last = page === pages.length - 1;
    return (
      <section className="sp-ending" data-testid="choice-recap">
        <div className="recap-desk">
          <h1 ref={heading} tabIndex={-1}>My choices · {page + 1} of {pages.length}</h1>
          <div className="decision-book">
            <div aria-hidden="true" className="decision-art" style={{ backgroundImage: 'url(/phase0/' + (current.place ?? 'forest') + '.webp)' }}>
              {[avatar, ...portraits].map((url, i) => url && (
                <img key={url + i} alt="" src={url} onError={e => { e.currentTarget.hidden = true; }} />
              ))}
            </div>
            <div className="decision-copy" aria-live="polite" aria-atomic="true">
              {current.question && <p>{current.question}</p>}
              <p><strong>{name?.trim() || 'You'} chose</strong></p>
              <p>{current.answer}</p>
            </div>
          </div>
          <div className="ending-actions">
            <Button variant="outline" onClick={() => turn(page - 1)}>Previous</Button>
            <Button onClick={last ? onContinue : () => turn(page + 1)}>{last ? 'Continue' : 'Next'}</Button>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="sp-ending" data-testid="story-ending">
      <div className="ending-paper">
        {avatar || animation ? (
          <div className="ending-cast" aria-hidden="true">
            <Companions urls={portraits}>
              <ChildAvatarAnimation avatarUrl={avatar} avatarAnimationUrl={still ? null : animation} size="lg" />
            </Companions>
          </div>
        ) : <div className="ending-stars" aria-hidden="true">✦　★　✦</div>}
        <h1 ref={heading} tabIndex={-1}>{name?.trim() ? 'You did it, ' + name.trim() + '!' : 'You did it!'}</h1>
        <p>Your story is ready.</p>
        <div className="ending-actions">
          {pages.length > 0 && <Button onClick={() => turn(0)}><BookOpen /> My choices</Button>}
          <Button variant={pages.length ? 'outline' : 'default'} onClick={onContinue}>Continue</Button>
        </div>
      </div>
    </section>
  );
}
