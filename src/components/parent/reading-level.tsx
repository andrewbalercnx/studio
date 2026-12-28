'use client';
import { useContext } from 'react';
import { Illustrated } from '@/components/phase0/theme';

import { useState } from 'react';
import { levels, validLevel, type Level } from '@/lib/reading-level';

export const examples = {
  together: ['Read together', 'A little fox. A big moon.'],
  first: ['First words', 'The fox looks up. The moon is bright.'],
  growing: ['Growing reader', 'The fox follows a bright moon through the trees.'],
  confident: ['Confident reader', 'As the moon rises, the fox slips quietly through the trees.'],
  fluent: ['Fluent reader', 'Moonlight spills through the branches as the fox follows a winding path across the forest.'],
};

export function ReadingLevel({ value, onChange }: {
  value?: Level | null;
  onChange: (value: Level | null) => void | Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const pilot = useContext(Illustrated);
  if (!pilot) return null;
  return (
    <div className="reading-choice">
      <label htmlFor="reading-level" className="font-semibold">Reading level</label>
      <details className="text-sm">
        <summary className="cursor-pointer py-3 font-medium underline underline-offset-4">Compare reading levels</summary>
        <p>Preview only. Automatic matches your child’s age.</p>
        <dl className="mt-2 space-y-3 rounded-xl bg-white p-3">
          {levels.map(level => (
            <div key={level}>
              <dt className="font-semibold">{examples[level][0]}</dt>
              <dd>“{examples[level][1]}”</dd>
            </div>
          ))}
        </dl>
      </details>
      <select id="reading-level" value={value ?? ''} disabled={saving} aria-describedby="level-note"
        onChange={async event => {
          setSaving(true);
          try { await onChange(validLevel(event.target.value)); } finally { setSaving(false); }
        }}>
        <option value="">Automatic · match their age</option>
        {levels.map(level => <option key={level} value={level}>{examples[level][0]}</option>)}
      </select>
      <p aria-live="polite" className="text-sm">{value ? `“${examples[value][1]}”` : 'The words and sentences grow with your child.'}</p>
      <p id="level-note" className="text-sm">Applies to new stories. You can change this on their profile.</p>
    </div>
  );
}
