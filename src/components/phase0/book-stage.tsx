'use client';

import { useContext, type ReactNode } from 'react';
import { Illustrated } from './theme';
import { StoryStage } from './story-stage';
import './book-stage.css';

export function BookStage({ children }: { children: ReactNode }) {
  const illustrated = useContext(Illustrated);
  return (
    <div className={illustrated ? 'sp-book-stage' : undefined}>
      <StoryStage turns={[]}>{children}</StoryStage>
    </div>
  );
}
