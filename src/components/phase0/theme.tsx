'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { getImageProps } from 'next/image';
import { usePathname } from 'next/navigation';
import { useFeatureFlag } from '@/hooks/use-feature-flag';
import { destination } from './story-setting';
import { surface } from './surface';
import './theme.css';

export const ThemePending = createContext(false);
export const Illustrated = createContext(false);
export function PhaseShell({ children }: { children: ReactNode }) {
  const area = surface(usePathname() || '');
  const { enabled, loading } = useFeatureFlag('storypic_phase0');
  const active = !!area && enabled === true;
  return (
    <ThemePending.Provider value={!!area && !!loading}>
    <Illustrated.Provider value={active}>
      <div className="relative flex min-h-screen flex-col" data-scene={active ? area : undefined}>
        {children}
      </div>
    </Illustrated.Provider>
    </ThemePending.Provider>
  );
}

export const art = [
  'forest',
  'meadow',
  'evening',
  'family',
  'hero',
  'rabbit',
  'owl',
  'dragon',
  'book',
  'paper',
  'books',
  'chest',
  'chick',
  'unicorn',
  'castle',
  'egg',
] as const;
export type Art = (typeof art)[number];
// One responsive sheet for 16 illustrations. Each tile is 300px across at 2x.
const artwork = getImageProps({ src: '/phase0/art.webp', alt: '', width: 600, height: 400 }).props.src;

export function ArtTile({ name, className = '' }: { name: Art; className?: string }) {
  const index = art.indexOf(name);
  return (
    <span
      aria-hidden
      data-art={name}
      className={'sp-art ' + className}
      style={{ backgroundImage: 'url("' + artwork + '")', backgroundPosition: ((index % 4) * 100) / 3 + '% ' + (Math.floor(index / 4) * 100) / 3 + '%' }}
    />
  );
}

export function Invitation({ signup }: { signup: boolean }) {
  if (!useContext(Illustrated)) return null;
  return (
    <section className="sp-invite">
      <h1>{signup ? 'Make your child the hero' : 'Back to story time'}</h1>
      <p>
        {signup
          ? 'Will they sing to a mysterious egg or tap its shell? Your child chooses what happens next with an AI storyteller. Read the illustrated book together.'
          : 'Sign in to find your family’s stories and keep creating.'}
      </p>
      <ArtTile name={signup ? 'book' : 'family'} />
    </section>
  );
}

export function ChoiceArt({ label, children }: { label: string; children: ReactNode }) {
  const active = useContext(Illustrated);
  const setting = active && destination(label);
  if (setting) return <img className="sp-destination" src={'/phase0/' + setting + '.webp'} alt="" />;
  const key = label
    .trim()
    .toLowerCase()
    .replace(/^(a|an|the) /, '');
  const match = (['chick', 'unicorn', 'castle', 'dragon', 'rabbit', 'owl', 'egg', 'book'] as const).find(
    (name) => name === key,
  );
  return active && match ? <ArtTile name={match} className="sp-choice" /> : children;
}

export function Companions({ urls, children }: { urls: string[]; children: ReactNode }) {
  if (!useContext(Illustrated)) return children;
  return (
    <div className="sp-dance">
      {urls[0] && <img key={urls[0]} src={urls[0]} alt="" onError={e => { e.currentTarget.hidden = true; }} />}
      <div className="sp-centre">{children}</div>
      {urls[1] && <img key={urls[1]} src={urls[1]} alt="" onError={e => { e.currentTarget.hidden = true; }} />}
    </div>
  );
}
