'use client';
import { useContext } from 'react';
import { Illustrated } from '@/components/phase0/theme';
import { ReadingLevel } from '@/components/parent/reading-level';

import Link from 'next/link';
/* eslint-disable @next/next/no-img-element -- Storage token URLs, not optimisable */

/**
 * Guided setup, once per child: one question per screen, with progress dots. Only the first
 * screen (name and age) cannot be skipped; the child is made when it is answered, and every later
 * screen saves its answers to that child. The same flow runs for "Add another child".
 *
 * It uses the same parts as the child page (`src/components/parent/child`), so each fact has one form.
 */
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useHandOver } from '@/hooks/use-hand-over';
import { useOutOfCreditsToast } from '@/components/purchases/out-of-credits';
import { track, ANALYTICS_EVENTS } from '@/lib/analytics';
import { DEFAULT_TTS_VOICE } from '@/lib/tts-config';
import { api, newIdempotencyKey, type CharacterView, type ChildView } from '@/lib/api';
import { cn } from '@/lib/utils';
import { AboutBox, BirthdayPicker, KeepOutPicker, LikesPicker, NameCheck, PronounPicker, friendLabel } from '@/components/parent/child/parts';
import { FriendForm } from '@/components/parent/child/FriendForm';
import { NarratorPicker } from '@/components/parent/child/NarratorPicker';
import { PhotoPicker } from '@/components/parent/photo-picker';
import { photoToDataUrl } from '@/lib/photo';

const STEPS = ['star', 'photo', 'about', 'world', 'reading', 'ready'] as const;
type Step = (typeof STEPS)[number];
const MAX_SETUP_PHOTOS = 3;
const MAX_SETUP_FRIENDS = 3;

type Star = { displayName: string; dateOfBirth: string | null; pronouns: string | null; namePronunciation: string | null };
const EMPTY_STAR: Star = { displayName: '', dateOfBirth: null, pronouns: null, namePronunciation: null };

export default function GuidedSetupPage() {
  const pilot = useContext(Illustrated);
  const router = useRouter();
  const { toast } = useToast();
  const outOfCredits = useOutOfCreditsToast();
  const { handOver: handOverTo } = useHandOver();

  const [step, setStep] = useState<Step>('star');
  const [star, setStar] = useState<Star>(EMPTY_STAR);
  const [child, setChild] = useState<ChildView | null>(null);
  const [likes, setLikes] = useState<string[]>([]);
  const [keepOut, setKeepOut] = useState<string[]>([]);
  const [about, setAbout] = useState<string | null>(null);
  const [friends, setFriends] = useState<CharacterView[]>([]);
  const [readAloud, setReadAloud] = useState(true);
  const [spokenTurns, setSpokenTurns] = useState(false);
  const [level, setLevel] = useState<import('@/lib/reading-level').Level | null>(null);
  const [voice, setVoice] = useState(DEFAULT_TTS_VOICE);
  const [busy, setBusy] = useState(false);
  const createKey = useRef(newIdempotencyKey());

  const name = star.displayName.trim() || 'your child';
  const index = STEPS.indexOf(step);
  const next = () => setStep(STEPS[Math.min(index + 1, STEPS.length - 1)]);
  const back = () => setStep(STEPS[Math.max(index - 1, 0)]);

  const attempt = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      if (outOfCredits(error)) return;
      toast({ title: 'That did not save', description: error instanceof Error ? error.message : String(error), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  /** Make the child (or save the first screen again after "Back"). */
  const saveStar = () =>
    attempt(async () => {
      const fields = { displayName: star.displayName.trim(), dateOfBirth: star.dateOfBirth, pronouns: star.pronouns, namePronunciation: star.namePronunciation?.trim() || null };
      if (child) {
        setChild(await api.people.update('child', child.id, fields));
      } else {
        const made = await api.people.create('child', {
          ...fields,
          description: null,
          likes: [],
          dislikes: [],
          preferredVoiceId: DEFAULT_TTS_VOICE,
          autoReadAloud: true,
          idempotencyKey: createKey.current,
        });
        setChild(made);
        track(ANALYTICS_EVENTS.childCreated, { source: 'setup' });
      }
      next();
    });

  const addPhotos = (files: File[]) =>
    attempt(async () => {
      if (!child) return;
      let latest: ChildView = child;
      for (const file of files.slice(0, MAX_SETUP_PHOTOS - child.photoIds.length)) {
        const view = await api.people.addPhoto('child', child.id, await photoToDataUrl(file));
        if (view.kind === 'child') latest = view;
      }
      setChild(latest);
    });

  const saveAbout = () =>
    attempt(async () => {
      if (!child) return;
      setChild(await api.people.update('child', child.id, { likes, dislikes: keepOut, description: about?.trim() || null }));
      next();
    });

  const saveReading = () =>
    attempt(async () => {
      if (!child) return;
      setChild(await api.people.update('child', child.id, { autoReadAloud: readAloud, spokenTurns, ...(pilot ? { readingLevel: level } : {}), preferredVoiceId: voice }));
      next();
    });

  const handOver = () => {
    if (!child) return;
    handOverTo(child.id);
  };

  const startAgain = () => {
    createKey.current = newIdempotencyKey();
    setStar(EMPTY_STAR);
    setChild(null);
    setLikes([]);
    setKeepOut([]);
    setAbout(null);
    setFriends([]);
    setReadAloud(true);
    setSpokenTurns(false);
    setLevel(null);
    setVoice(DEFAULT_TTS_VOICE);
    setStep('star');
  };

  const skip = (
    <Button type="button" variant="ghost" onClick={next} disabled={busy}>Skip</Button>
  );

  return (
    <div className="mx-auto max-w-xl space-y-4" data-testid="guided-setup">
      <div className={pilot ? "family-ribbon flex items-center justify-center gap-2" : "flex justify-center gap-2"} role="status" aria-label={`Step ${index + 1} of ${STEPS.length}`}>
        {pilot && <span className="mr-1 text-sm font-medium">Step {index + 1} of {STEPS.length}</span>}
        {STEPS.map((s, i) => (
          <span key={s} className={cn('h-2 w-2 rounded-full', i <= index ? 'bg-primary' : 'bg-muted')} />
        ))}
      </div>

      {step === 'star' && (
        <Card>
          <CardHeader>
            <CardTitle>Who’s the star?</CardTitle>
            <CardDescription>Every story is about them.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1">
              <Label htmlFor="star-name">Their name</Label>
              <Input id="star-name" value={star.displayName} onChange={(e) => setStar({ ...star, displayName: e.target.value })} maxLength={60} autoFocus />
            </div>
            {star.displayName.trim() && (
              <NameCheck name={star.displayName} pronunciation={star.namePronunciation} onPronunciation={(namePronunciation) => setStar({ ...star, namePronunciation })} />
            )}
            <div className="space-y-1">
              <Label htmlFor="star-birthday">Birthday</Label>
              <BirthdayPicker id="star-birthday" value={star.dateOfBirth} onChange={(dateOfBirth) => setStar({ ...star, dateOfBirth })} />
              <p className="text-xs text-muted-foreground">We use this to pitch the words and keep stories safe for {name}’s age.</p>
            </div>
            <div className="space-y-1">
              <Label>In stories, {name} is</Label>
              <PronounPicker value={star.pronouns} onChange={(pronouns) => setStar({ ...star, pronouns })} />
            </div>
            <div className="flex justify-end">
              <Button type="button" onClick={saveStar} disabled={busy || !star.displayName.trim() || !star.dateOfBirth}>
                {busy && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />} Next
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 'photo' && child && (
        <Card>
          <CardHeader>
            <CardTitle>Add a photo of {name}</CardTitle>
            <CardDescription>So the pictures look like {name}. One to three clear photos of their face work best: in good light, looking at you.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {child.photoIds.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {child.photoIds.map(({ id, url }, i) => (
                  <img key={id} src={url} alt={`Photo ${i + 1}`} className="aspect-square w-full rounded-md object-cover" />
                ))}
              </div>
            )}
            {child.photoIds.length < MAX_SETUP_PHOTOS && (
              <PhotoPicker
                onFiles={(files) => void addPhotos(files)}
                multiple
                disabled={busy}
                takeLabel={child.photoIds.length === 0 ? `Take a photo of ${name}` : 'Take another'}
                chooseLabel={child.photoIds.length === 0 ? 'Choose from my photos' : 'Add from my photos'}
                testId="setup-photo-input"
              />
            )}
            {busy && <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" /> Uploading…</p>}
            <p className="text-xs text-muted-foreground">No photo? {name} is imagined from what you tell us next.</p>
            <p className="text-xs text-muted-foreground" data-testid="setup-photo-ai-notice">
              Only your family sees these photos in StoryPic. Google&apos;s Gemini looks at them to describe {name} and to draw {name}
              into the pictures. We use Gemini&apos;s paid service, so Google does not use them to improve its products. For a
              moving avatar, fal.ai animates the drawn portrait, never the photos.{' '}
              <Link href="/privacy#processors" className="underline" target="_blank">
                How we handle photos
              </Link>
            </p>
            <div className="flex justify-between">
              <Button type="button" variant="outline" onClick={back} disabled={busy}>Back</Button>
              <div className="flex gap-2">
                {child.photoIds.length === 0 && skip}
                {child.photoIds.length > 0 && <Button type="button" onClick={next} disabled={busy}>Next</Button>}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 'about' && child && (
        <Card>
          <CardHeader>
            <CardTitle>Tell us about {name}</CardTitle>
            <CardDescription>The storyteller weaves these in.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label>{name} loves</Label>
              <LikesPicker value={likes} onChange={setLikes} dateOfBirth={child.dateOfBirth} />
            </div>
            <div className="space-y-2">
              <Label>A little more</Label>
              <AboutBox name={name} value={about} onChange={setAbout} />
            </div>
            <div className="space-y-2">
              <Label>Keep out of stories</Label>
              <KeepOutPicker value={keepOut} onChange={setKeepOut} />
            </div>
            <div className="flex justify-between">
              <Button type="button" variant="outline" onClick={back} disabled={busy}>Back</Button>
              <div className="flex gap-2">
                {skip}
                <Button type="button" onClick={saveAbout} disabled={busy}>Next</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 'world' && child && (
        <Card>
          <CardHeader>
            <CardTitle>Who’s in {name}’s world?</CardTitle>
            <CardDescription>A pet, a favourite toy, a grandparent or a friend can join the stories.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {friends.length > 0 && (
              <ul className="space-y-1 text-sm" data-testid="setup-friends">
                {friends.map((f) => (
                  <li key={f.id}>
                    <span className="font-medium">{f.displayName}</span> · {friendLabel(f.type, f.relationship)}
                  </li>
                ))}
              </ul>
            )}
            {friends.length < MAX_SETUP_FRIENDS && (
              <FriendForm childId={child.id} childName={name} onAdded={(f) => setFriends((all) => [...all, f])} />
            )}
            <div className="flex justify-between">
              <Button type="button" variant="outline" onClick={back} disabled={busy}>Back</Button>
              {friends.length === 0 ? skip : <Button type="button" onClick={next}>Next</Button>}
            </div>
          </CardContent>
        </Card>
      )}

      {step === 'reading' && child && (
        <Card>
          <CardHeader>
            <CardTitle>{pilot ? `Reading with ${name}` : 'Reading aloud'}</CardTitle>
            <CardDescription>{pilot ? 'Choose how the story sounds and how easy it is to read.' : `The narrator can read every page to ${name}.`}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {pilot && <ReadingLevel value={level} onChange={setLevel} />}
            <label className="flex items-center justify-between gap-4">
              <span className="font-medium">Read to me</span>
              <Switch checked={readAloud} onCheckedChange={setReadAloud} aria-label="Read to me" />
            </label>
            <label className="flex items-center justify-between gap-4">
              <span>
                <span className="block font-medium">Spoken story choices</span>
                <span className="block text-sm text-muted-foreground">While {name} makes a story, each question and choice is read out, so {name} can play before reading.</span>
              </span>
              <Switch checked={spokenTurns} onCheckedChange={setSpokenTurns} aria-label="Spoken story choices" data-testid="setup-spoken-turns" />
            </label>
            <div className="space-y-1">
              <Label>Narrator</Label>
              <NarratorPicker value={voice} onChange={setVoice} />
            </div>
            <p className="text-sm text-muted-foreground">You can record your own voice later, on {name}’s page.</p>
            <div className="flex justify-between">
              <Button type="button" variant="outline" onClick={back} disabled={busy}>Back</Button>
              <div className="flex gap-2">
                {skip}
                <Button type="button" onClick={saveReading} disabled={busy}>Next</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 'ready' && child && (
        <Card>
          <CardHeader>
            <CardTitle>{name} is ready</CardTitle>
            <CardDescription>{pilot ? `Hand over the device so ${name} can start a story. To come back, tap the lock and enter your parent PIN.` : `You can change any of this on ${name}’s page.`}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button type="button" onClick={handOver} data-testid="setup-hand-over">Hand over to {name}</Button>
            <Button type="button" variant="outline" onClick={startAgain}>Add another child</Button>
            <Button type="button" variant="ghost" onClick={() => router.push(`/parent/children/${child.id}`)}>Open {name}’s page</Button>
            {pilot && <Button type="button" variant="ghost" onClick={() => router.push('/parent')}>See all children</Button>}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
