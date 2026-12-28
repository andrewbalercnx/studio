'use client';

import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import type { StoryDoc, TurnDoc } from '@/lib/stories/types';
import { visibleCompanions } from './cast';

function usePortrait(owner: string | undefined, person?: { kind: 'child' | 'character'; id: string }) {
  const db = useFirestore();
  const path = person && owner ? (person.kind === 'child' ? 'children/' : 'characters/') + person.id : null;
  const [portrait, setPortrait] = useState<{ path: string; owner: string; url: string } | null>(null);
  useEffect(() => {
    setPortrait(null);
    if (!db || !path || !owner) return;
    // A removed companion may no longer be readable. Decorative imagery
    // should never interrupt play or trigger a global permission dialog.
    return onSnapshot(
      doc(db, path),
      (snapshot) => {
        const data = snapshot.data();
        const url = data?.likeness?.avatar;
        setPortrait(
          data?.ownerUid === owner && !data?.deletedAt && typeof url === 'string' && url
            ? { path, owner, url }
            : null,
        );
      },
      () => setPortrait(null),
    );
  }, [db, path, owner]);
  return portrait && portrait.owner === owner && portrait.path === path ? portrait.url : null;
}

export function useCompanions(
  story: StoryDoc | null,
  turns: TurnDoc[],
  met: ReadonlySet<string>,
  through: number,
) {
  const [left, right] = visibleCompanions(story?.cast, turns, met, through);
  const first = usePortrait(story?.ownerUid, left);
  const second = usePortrait(story?.ownerUid, right);
  return [first, second].filter((url): url is string => !!url);
}
