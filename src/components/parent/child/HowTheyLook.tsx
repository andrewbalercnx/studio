'use client';
/* eslint-disable @next/next/no-img-element -- Storage token URLs (and emulator URLs under TEST_MODE), not optimisable */

/**
 * How a child or character looks: the photos, and the portrait the book pictures are drawn from.
 * The likeness parts are made by server jobs, so this refreshes itself while any part is working.
 * The avatar, dance and redo buttons sit behind "Doesn't look right?": they are rarely needed.
 *
 * A character's photo is of someone else, so the parent ticks that they have that person's OK
 * before it uploads; the server refuses it otherwise (`CONSENT_REQUIRED`).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ImagePlus, LoaderCircle, RefreshCw, Trash2, User as UserIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useOutOfCreditsToast } from '@/components/purchases/out-of-credits';
import { api, fileToDataUrl, likenessBusy, type LikenessPart, type PersonView } from '@/lib/api';

const POLL_MS = 4_000;
const MAX_PHOTOS = 10;
const PART_LABEL: Record<LikenessPart, string> = { describe: 'Reading the photos', portrait: 'Drawing the portrait', avatar: 'Drawing the avatar', animate: 'Making the dance' };

/** The photo consent line, shared with the quick-add friend form. */
export function ConsentTick({ checked, onChange, id }: { checked: boolean; onChange: (checked: boolean) => void; id: string }) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm">
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} data-testid="photo-consent" />
      I have their OK to use this photo
    </label>
  );
}

export function HowTheyLook({ person: initial, onChange }: { person: PersonView; onChange?: (person: PersonView) => void }) {
  const { toast } = useToast();
  const outOfCredits = useOutOfCreditsToast();
  const [person, setPerson] = useState<PersonView>(initial);
  const [pending, setPending] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => setPerson(initial), [initial]);

  const apply = useCallback((next: PersonView) => {
    setPerson(next);
    onChangeRef.current?.(next);
  }, []);

  const busy = likenessBusy(person);
  useEffect(() => {
    if (!busy) return;
    let stopped = false;
    const timer = setInterval(async () => {
      try {
        const next = await api.people.get(person.kind, person.id);
        if (!stopped) apply(next);
      } catch {
        // Keep the last view; the next tick tries again.
      }
    }, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [busy, person.kind, person.id, apply]);

  const run = useCallback(
    async (label: string, action: () => Promise<PersonView>, done?: string) => {
      setPending(label);
      try {
        apply(await action());
        if (done) toast({ title: done });
      } catch (error) {
        if (outOfCredits(error)) return;
        toast({ title: 'That did not work', description: error instanceof Error ? error.message : String(error), variant: 'destructive' });
      } finally {
        setPending(null);
      }
    },
    [apply, toast, outOfCredits]
  );

  const isCharacter = person.kind === 'character';
  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    await run('upload', () => api.people.addPhoto(person.kind, person.id, dataUrl, isCharacter ? consent : undefined), 'Photo added');
  };

  const { likeness, likenessStatus, photoIds } = person;
  const working = (Object.keys(PART_LABEL) as LikenessPart[]).filter((part) => likenessStatus[part] === 'working');
  const failed = (Object.keys(PART_LABEL) as LikenessPart[]).filter((part) => likenessStatus[part] === 'failed');
  const picture = likeness.portrait ?? likeness.avatar;

  return (
    <div className="space-y-4" data-testid="likeness-panel">
      <div className="flex items-center gap-4">
        {picture ? (
          <img src={picture} alt={`${person.displayName} in the books`} className="h-28 w-28 rounded-xl border object-cover" data-testid={likeness.portrait ? 'likeness-portrait' : 'likeness-avatar'} />
        ) : (
          <div className="flex h-28 w-28 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            {busy ? <LoaderCircle className="h-8 w-8 animate-spin" /> : <UserIcon className="h-8 w-8" />}
          </div>
        )}
        <div className="space-y-1 text-sm">
          {likeness.portrait ? (
            <p className="font-medium">{person.displayName} will look like this in books.</p>
          ) : photoIds.length === 0 ? (
            <p className="font-medium">No photos yet. {person.displayName} is imagined from what you wrote.</p>
          ) : (
            <p className="font-medium">Drawing {person.displayName} from the photos…</p>
          )}
          {person.avatarImagined && (
            <Badge variant="outline" data-testid="likeness-imagined">Imagined</Badge>
          )}
          {working.map((part) => (
            <p key={part} className="flex items-center gap-1 text-muted-foreground" data-testid={`likeness-${part}-working`}>
              <LoaderCircle className="h-3 w-3 animate-spin" /> {PART_LABEL[part]}
            </p>
          ))}
          {failed.length > 0 && <p className="text-destructive">Something did not draw. Try “Doesn’t look right?” below.</p>}
        </div>
      </div>

      {likeness.appearance && (
        <p className="rounded-md bg-muted/50 p-3 text-sm text-muted-foreground" data-testid="likeness-appearance">{likeness.appearance}</p>
      )}

      {photoIds.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {photoIds.map(({ id, url }, index) => (
            <div key={id} className="group relative">
              <img src={url} alt={`Photo ${index + 1}`} className="aspect-square w-full rounded-md object-cover" />
              <Button type="button" size="icon" variant="destructive" className="absolute right-1 top-1 h-7 w-7 opacity-0 transition group-hover:opacity-100 focus:opacity-100" disabled={!!pending} onClick={() => run('remove', () => api.people.removePhoto(person.kind, person.id, id), 'Photo removed')} aria-label={`Remove photo ${index + 1}`}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}

      {photoIds.length < MAX_PHOTOS && (
        <div className="space-y-2">
          {isCharacter && <ConsentTick id={`consent-${person.id}`} checked={consent} onChange={setConsent} />}
          <label className="flex items-center gap-2 text-sm font-medium">
            <ImagePlus className="h-4 w-4" /> {photoIds.length === 0 ? 'Add a photo' : 'Add another photo'}
            <Input type="file" accept="image/*" onChange={handleFile} disabled={!!pending || (isCharacter && !consent)} className="max-w-xs cursor-pointer" data-testid="likeness-photo-input" />
          </label>
          {pending === 'upload' && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" /> Uploading…</p>
          )}
        </div>
      )}

      <Collapsible>
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" size="sm" className="px-0 text-muted-foreground">
            Doesn’t look right? <ChevronDown className="ml-1 h-4 w-4" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-3 pt-2">
          {likeness.avatar && (
            <div className="flex items-center gap-3">
              <img src={likeness.avatar} alt={`${person.displayName}'s avatar`} className="h-16 w-16 rounded-full object-cover" />
              {person.kind === 'child' && likeness.avatarAnimation && (
                /\.(mp4|webm)/.test(likeness.avatarAnimation) ? (
                  <video src={likeness.avatarAnimation} className="h-16 w-16 rounded-full object-cover" autoPlay loop muted playsInline aria-label="Dancing avatar" data-testid="likeness-dance" />
                ) : (
                  <img src={likeness.avatarAnimation} alt="Dancing avatar" className="h-16 w-16 rounded-full object-cover" data-testid="likeness-dance" />
                )
              )}
              <p className="text-xs text-muted-foreground">The avatar is only for the app; the books use the portrait.</p>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {photoIds.length > 0 && (
              <Button type="button" variant="outline" size="sm" disabled={!!pending} onClick={() => run('refresh', () => api.people.refreshLikeness(person.kind, person.id), 'Drawing again from the photos')}>
                <RefreshCw className="mr-1 h-4 w-4" /> Draw again from the photos
              </Button>
            )}
            {likeness.portrait && (
              <Button type="button" variant="outline" size="sm" disabled={!!pending} onClick={() => run('avatar', () => api.people.setAvatar(person.kind, person.id, 'portrait'), 'Drawing a new avatar')}>
                New avatar from the portrait
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" disabled={!!pending} onClick={() => run('avatar', () => api.people.setAvatar(person.kind, person.id, 'description'), 'Drawing a new avatar')}>
              New avatar from the words
            </Button>
            {photoIds.map(({ id }, index) => (
              <Button key={id} type="button" variant="outline" size="sm" disabled={!!pending} onClick={() => run('avatar', () => api.people.setAvatar(person.kind, person.id, 'photo', id), 'Avatar set')}>
                Photo {index + 1} as avatar
              </Button>
            ))}
            {person.kind === 'child' && likeness.avatar && likenessStatus.animate !== 'working' && (
              <Button type="button" variant="outline" size="sm" disabled={!!pending} onClick={() => run('animate', () => api.people.animateAvatar(person.id), 'Making the dance again')} data-testid="likeness-animate">
                Make the dance again
              </Button>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
