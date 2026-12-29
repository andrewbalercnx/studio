'use client';

import { Companions } from './theme';
import { StillStory } from './story-stage';
import { ChildAvatarAnimation } from '@/components/child/child-avatar-animation';
import { HearStory } from './hear-story';
import { useCompanions } from './use-companions';
import type { StoryDoc, TurnDoc } from '@/lib/stories/types';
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
  title: string | null;
  story: StoryDoc;
  met: ReadonlySet<string>;
  hasNewFriends: boolean;
  turns: TurnDoc[];
  marker: string;
  avatar: string | null;
  animation: string | null;
  portraits: string[];
  name?: string | null;
  onContinue: () => void;
};

export function StoryEnding({ title, story, met, hasNewFriends, turns, marker, name, avatar, animation, portraits, onContinue }: EndingProps) {
  const pages = useMemo(() => recapPages(turns), [turns]);
  const [page, turn] = useState(-1);
  const current = pages[page];
  const nextAction = hasNewFriends ? 'Keep my friends?' : 'Make my book';
  const spoken = turns.some(t => !!t.narration);
  const pageCast = useCompanions(current ? story : null, turns, met, current?.index ?? 0);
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
          <div key={current.index} className="decision-book">
            <div aria-hidden="true" className="decision-art" style={{ backgroundImage: 'url(/phase0/' + (current.place ?? 'forest') + '.webp)' }}>
              {[avatar, ...pageCast].map((url, i) => url && (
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
            <Button variant="outline" onClick={() => turn(page - 1)}>{page ? 'Previous' : 'Back'}</Button>
            {spoken && <HearStory key={page} text={`${current.question || ''} ${name?.trim() || 'You'} chose ${current.answer}`} />}
            <Button onClick={last ? onContinue : () => turn(page + 1)}>{last ? nextAction : 'Next'}</Button>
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
        <p className="sp-story-title">{title?.trim() || 'Your story is ready.'}</p>
        {pages.length > 0 && <p className="sp-byline">You made {pages.length} {pages.length === 1 ? 'choice' : 'choices'}!</p>}
        <div className="ending-actions">
          <Button onClick={onContinue}><BookOpen /> {nextAction}</Button>
          {pages.length > 0 && <Button variant="outline" onClick={() => turn(0)}>My choices</Button>}
        </div>
      </div>
    </section>
  );
}
