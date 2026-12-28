'use client';

import { useEffect, useState } from 'react';
import { api, type CharacterView } from '@/lib/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

export function FriendPicker({ childId, ownerUid, selected, choose }: {
  childId: string;
  ownerUid: string;
  selected?: CharacterView;
  choose: (friend?: CharacterView) => void;
}) {
  const [open, setOpen] = useState(false);
  const [friends, setFriends] = useState<CharacterView[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => { setOpen(location.hash === '#friends'); }, []);
  useEffect(() => {
    if (!open || friends) return;
    let active = true;
    setFailed(false);
    api.people.listCharacters({ childId }).then(list => {
      if (active) setFriends(list.filter(f => f.ownerUid === ownerUid &&
        (f.childId === null || f.childId === childId) &&
        (f.origin === 'parent' || f.keep === 'kept')));
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [childId, ownerUid, open, friends, attempt]);
  return (
    <section id="friends" className="rounded-3xl bg-white/95 p-3 text-center shadow-md">
      <button className="min-h-12 w-full font-kid text-xl font-bold" aria-expanded={open} onClick={() => setOpen(!open)}>
        My friends {selected && '· ' + selected.displayName} {open ? '−' : '+'}
      </button>
      {open && <>
        {failed ? <button className="min-h-12 underline" onClick={() => retry(attempt + 1)}>Try loading friends again</button>
          : !friends ? <p role="status">Finding friends…</p>
          : !friends.length ? <p>Your friends will appear here.</p>
          : <><p>Pick a friend, then choose how to start.</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {friends.map(friend => {
                const picked = selected?.id === friend.id;
                return <button key={friend.id} aria-pressed={picked} onClick={() => choose(picked ? undefined : friend)}
                  className="rounded-2xl p-1 font-bold [overflow-wrap:anywhere] aria-pressed:bg-amber-100 aria-pressed:ring-2 aria-pressed:ring-amber-700">
                  <Avatar className="mx-auto h-16 w-16 shadow">
                    {friend.likeness.avatar && <AvatarImage src={friend.likeness.avatar} alt="" />}
                    <AvatarFallback>{friend.displayName.charAt(0)}</AvatarFallback>
                  </Avatar>
                  {picked && '✓ '}{friend.displayName}
                </button>;
              })}
            </div></>}
      </>}
    </section>
  );
}
