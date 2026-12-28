'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { TurnDoc } from '@/lib/stories/types';
import { Illustrated } from './theme';
import { Landscape } from './landscape';
import { Parallax } from './parallax';
import { storySetting } from './story-setting';
import './story-stage.css';

export const StillStory = createContext(false);

export function StoryStage({ turns, through, children }: {
  turns: TurnDoc[];
  through?: number;
  children: ReactNode;
}) {
  const [paused, pause] = useState(false);
  const illustrated = useContext(Illustrated);
  const [reduced, reduce] = useState(false);
  useEffect(() => {
    if (!illustrated) return;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => reduce(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [illustrated]);
  const setting = illustrated ? storySetting(turns, through) : undefined;
  // Keep the same parent and child slots when the remote flag resolves mid-turn.
  return (
    <div className={illustrated ? 'sp-play paper-world' : 'bg-cream'} data-still={illustrated ? paused : undefined}>
      {illustrated && <Landscape story place={setting} setting={setting} />}
      {illustrated && (
        <div className="sp-view-controls">
          <Parallax paused={paused} />
          <button type="button" onClick={() => pause(!paused)}>
            {paused ? 'Resume' : 'Pause'} scenery
          </button>
        </div>
      )}
      <StillStory.Provider value={illustrated && reduced}>{children}</StillStory.Provider>
    </div>
  );
}

/** The profile picker and parent home share the same stationary controls and moving landscape. */
export function FamilyStage({ children }: { children: ReactNode }) {
  const active = useContext(Illustrated);
  if (!active) return children;
  return <div className="sp-family"><StoryStage turns={[]}>{children}</StoryStage></div>;
}
