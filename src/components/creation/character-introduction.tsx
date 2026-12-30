'use client';

/**
 * "Meet Pip!": the card a play screen shows before a prompt whose turn created
 * a character (`turn.introducedCast`, set by the server). The child sees the
 * new character's name, avatar and description before the story names them.
 *
 * The character is read with a live, read-only listener (owner-read rules) so
 * the avatar appears as soon as its job finishes. Continue waits for the
 * avatar, unless its job failed or it takes longer than `AVATAR_WAIT_MS` (two seconds with the illustrated theme).
 */
import { HearStory } from '@/components/phase0/hear-story';
import { Illustrated } from '@/components/phase0/theme';
import { useContext, useEffect, useMemo, useState } from 'react';
import { doc } from 'firebase/firestore';
import { ArrowRight, HelpCircle, LoaderCircle, Sparkles, UserPlus } from 'lucide-react';
import { useFirestore } from '@/firebase';
import { useDocument } from '@/lib/firestore-hooks';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

/** How long Continue waits for the avatar before letting the child go on without it. */
export const AVATAR_WAIT_MS = 45_000;

type CharacterDoc = {
  displayName?: string | null;
  description?: string | null;
  type?: string | null;
  likeness?: {
    avatar?: string | null;
    likenessJob?: { avatar?: { status?: string } | null } | null;
  } | null;
};

const TYPE_LABELS: Record<string, string> = { Family: 'Family', Friend: 'Friend', Pet: 'Pet', Toy: 'Toy', Other: 'New friend' };

export type CharacterIntroductionProps = {
  spoken?: boolean;
  characterId: string;
  /** Called when the child taps Continue. */
  onContinue: () => void;
};

export function CharacterIntroduction({ spoken, characterId, onContinue }: CharacterIntroductionProps) {
  const illustrated = useContext(Illustrated);
  const firestore = useFirestore();
  const ref = useMemo(() => (firestore ? doc(firestore, 'characters', characterId) : null), [firestore, characterId]);
  const { data: character, loading, error } = useDocument<CharacterDoc>(ref);
  const [waitedLongEnough, setWaitedLongEnough] = useState(false);

  useEffect(() => {
    setWaitedLongEnough(false);
    const timer = setTimeout(() => setWaitedLongEnough(true), illustrated ? 2000 : AVATAR_WAIT_MS);
    return () => clearTimeout(timer);
  }, [characterId, illustrated]);

  const displayName = character?.displayName?.trim() || 'a new friend';
  const description = character?.description?.trim() || null;
  const typeLabel = character?.type ? TYPE_LABELS[character.type] ?? character.type : null;
  const avatarUrl = character?.likeness?.avatar ?? null;
  const avatarStatus = character?.likeness?.likenessJob?.avatar?.status;
  const avatarGaveUp = avatarStatus === 'failed' || avatarStatus === 'cancelled';
  const avatarComing = !error && !avatarUrl && !avatarGaveUp && !waitedLongEnough;
  const canContinue = (illustrated && waitedLongEnough) || ((!loading || !!error) && !avatarComing);

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <Card
        className="w-full max-w-md bg-cream border-2 border-sun-line"
        data-testid="character-introduction"
      >
        <CardHeader className="text-center pb-2">
          <div className="flex justify-center mb-2">
            <Badge variant="secondary" className="gap-1 bg-sun-tint text-ink">
              <UserPlus className="h-3 w-3" />
              New character
            </Badge>
          </div>
          <CardTitle className="text-2xl text-ink flex items-center justify-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <span data-testid="character-introduction-name">Meet {displayName}!</span>
            <Sparkles className="h-5 w-5 text-primary" />
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-4">
          <div className="relative">
            <Avatar className="h-32 w-32 border-4 border-sun-line shadow-lg">
              {avatarUrl ? <AvatarImage src={avatarUrl} alt={displayName} /> : null}
              <AvatarFallback className="text-4xl bg-sun-tint text-sun-text">
                {avatarComing ? <HelpCircle className="h-16 w-16 text-primary" /> : displayName.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            {avatarComing && (
              <div className="absolute -bottom-1 left-1/2 -translate-x-1/2">
                <Badge variant="outline" className="text-xs bg-white gap-1 whitespace-nowrap">
                  <LoaderCircle className="h-3 w-3 animate-spin" />
                  Drawing {displayName}…
                </Badge>
              </div>
            )}
          </div>
          {typeLabel && (
            <Badge variant="outline" className="text-sm border-sun-line text-ink">
              {typeLabel}
            </Badge>
          )}
          {description && (
            <p className="text-center text-ink text-lg leading-relaxed" data-testid="character-introduction-description">
              {description}
            </p>
          )}
        </CardContent>
        <CardFooter className="flex flex-col items-center gap-2 pt-2">
          {spoken && character?.displayName && <HearStory text={`Meet ${displayName}! ${description || ''}`} />}
          <Button
            size="lg"
            onClick={onContinue}
            disabled={!canContinue}
            className="gap-2 bg-primary hover:bg-amber-edge text-primary-foreground text-lg"
            data-testid="character-introduction-continue"
          >
            Continue the adventure
            <ArrowRight className="h-4 w-4" />
          </Button>
          {avatarComing && <p className="text-xs text-sun-text">Wait a moment while we draw your new friend&apos;s picture…</p>}
        </CardFooter>
      </Card>
    </div>
  );
}
