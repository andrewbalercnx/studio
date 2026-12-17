'use client';

/**
 * "Keep Pip as a friend?": after a story is finished, one question for each character it made
 * (`StoryView.newFriends`, decided on the server, at most three). The question is read aloud and the
 * answers are pictures (a heart, a wave), so a child who cannot read can answer. A kept character
 * comes back in this child's stories; a wave leaves it in this story only.
 */
import { useEffect, useState } from 'react';
import type { StoryNewFriend } from '@storypic/shared-types';
import { Heart, Hand } from 'lucide-react';
import { api } from '@/lib/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';

export type KeepFriendProps = {
  friends: StoryNewFriend[];
  /** Called after the last answer. */
  onDone: () => void;
};

export function KeepFriend({ friends, onDone }: KeepFriendProps) {
  const [index, setIndex] = useState(0);
  const [sending, setSending] = useState(false);
  const friend = friends[index] ?? null;

  useEffect(() => {
    if (!friend) return;
    let audio: HTMLAudioElement | null = null;
    let cancelled = false;
    api
      .speak(`Keep ${friend.displayName} as a friend?`)
      .then((url) => {
        if (cancelled) return;
        audio = new Audio(url);
        return audio.play();
      })
      .catch(() => undefined); // the question is on screen too; no sound is no problem
    return () => {
      cancelled = true;
      audio?.pause();
    };
  }, [friend]);

  useEffect(() => {
    if (!friend) onDone();
  }, [friend, onDone]);

  if (!friend) return null;

  const answer = async (keep: boolean) => {
    setSending(true);
    // A failed answer is no answer: the character is simply not kept, and the story goes on.
    await api.people.keepFriend(friend.id, keep).catch((err) => console.warn('[KeepFriend] Answer not saved', err));
    setSending(false);
    setIndex((i) => i + 1);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-8 p-4 text-center" data-testid="keep-friend">
      <Avatar className="h-40 w-40 border-4 border-amber-200 shadow-lg">
        {friend.avatarUrl ? <AvatarImage src={friend.avatarUrl} alt={friend.displayName} className="object-cover" /> : null}
        <AvatarFallback className="text-5xl bg-amber-100 text-amber-700">{friend.displayName.charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
      <h1 className="text-3xl font-bold text-amber-900" data-testid="keep-friend-question">
        Keep {friend.displayName} as a friend?
      </h1>
      <div className="flex gap-8">
        <Button
          size="lg"
          disabled={sending}
          onClick={() => answer(true)}
          className="h-24 w-24 rounded-full bg-rose-500 hover:bg-rose-600"
          aria-label={`Keep ${friend.displayName}`}
          data-testid="keep-friend-yes"
        >
          <Heart className="!h-12 !w-12 fill-white text-white" />
        </Button>
        <Button
          size="lg"
          variant="outline"
          disabled={sending}
          onClick={() => answer(false)}
          className="h-24 w-24 rounded-full border-4 border-amber-300"
          aria-label={`Wave goodbye to ${friend.displayName}`}
          data-testid="keep-friend-no"
        >
          <Hand className="!h-12 !w-12 text-amber-600" />
        </Button>
      </div>
    </div>
  );
}
