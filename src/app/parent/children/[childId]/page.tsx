'use client';
import { Illustrated } from '@/components/phase0/theme';
import { ReadingLevel } from '@/components/parent/reading-level';

/**
 * One page per child: about them, how they look, who is in their world, reading aloud, and their
 * books. It replaces the child card's dialogs and the Manage Characters list. Each section edits in
 * place with the same parts as the guided setup, so there is one form per fact. Everything is read
 * and saved through `/api/children/**` and `/api/characters/**`.
 *
 * Who is in a child's world: their own characters and the family-wide ones (`GET
 * /api/characters?childId=`). Only the parent shares a character with the other children ("Also in
 * Noah's stories" sets `childId` to null) or removes it ("Don't bring back").
 */
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { BookOpen, ChevronDown, EyeOff, LoaderCircle, Pause, Play, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { DeleteButton } from '@/components/shared/DeleteWithUndo';
import { useToast } from '@/hooks/use-toast';
import { useHandOver } from '@/hooks/use-hand-over';
import { plural, useLibrarySummary } from '@/hooks/use-library-summary';
import { useChildren, usePerson } from '@/lib/people/use-people';
import { api, type CharacterView, type ChildProfileInput, type ChildView, type PersonView } from '@/lib/api';
import { VoiceSelector } from '@/components/parent/VoiceSelector';
import { AboutBox, BirthdayPicker, birthdayText, KeepOutPicker, LikesPicker, NameCheck, PronounPicker, friendLabel } from '@/components/parent/child/parts';
import { HowTheyLook } from '@/components/parent/child/HowTheyLook';
import { WaitingAnimationPicker } from '@/components/parent/child/WaitingAnimationPicker';
import { FriendForm } from '@/components/parent/child/FriendForm';

type About = Pick<ChildView, 'displayName' | 'dateOfBirth' | 'pronouns' | 'likes' | 'dislikes' | 'description'>;

function aboutOf(child: ChildView): About {
  return { displayName: child.displayName, dateOfBirth: child.dateOfBirth, pronouns: child.pronouns, likes: child.likes, dislikes: child.dislikes, description: child.description };
}

function Section({ title, description, children, testId }: { title: string; description?: string; children: React.ReactNode; testId: string }) {
  return (
    <Card id={testId} className="scroll-mt-20" data-testid={testId}>
      <CardHeader>
        <CardTitle className="text-xl">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

export default function ChildPage() {
  const pilot = useContext(Illustrated);
  const { childId } = useParams<{ childId: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { handOver: handOverTo, seeAs } = useHandOver();
  const { person, loading, errorCode, reload } = usePerson('child', childId);
  const { items: allChildren } = useChildren();
  const { summary, forChild, reload: reloadSummary } = useLibrarySummary();
  const [child, setChild] = useState<ChildView | null>(null);
  const [about, setAbout] = useState<About | null>(null);
  const [savingAbout, setSavingAbout] = useState(false);

  useEffect(() => {
    if (!person) return;
    setChild(person);
    setAbout((current) => current ?? aboutOf(person));
  }, [person]);

  const replace = useCallback((next?: PersonView) => {
    if (next?.kind === 'child') setChild(next);
  }, []);

  if (loading && !child) {
    return <div className="flex justify-center py-12"><LoaderCircle className="h-6 w-6 animate-spin" /></div>;
  }
  if (!child || !about) {
    return (
      <div className="py-12 text-center">
        <p className="mb-4 text-muted-foreground">{errorCode === 'CHILD_NOT_FOUND' ? 'This child is not in your family.' : 'Could not load this child.'}</p>
        <Button asChild variant="outline"><Link href="/parent">Back to home</Link></Button>
      </div>
    );
  }

  const name = child.displayName;
  const siblings = allChildren.filter((c) => c.id !== child.id);
  const counts = forChild(child.id);
  const childSlots = summary?.childSlots ?? null;
  const aboutChanged = JSON.stringify(about) !== JSON.stringify(aboutOf(child));

  const saveAbout = async () => {
    setSavingAbout(true);
    try {
      const saved = await api.people.update('child', child.id, { ...about, displayName: about.displayName.trim(), description: about.description?.trim() || null });
      setChild(saved);
      setAbout(aboutOf(saved));
      toast({ title: 'Saved' });
    } catch (error) {
      toast({ title: 'Could not save', description: error instanceof Error ? error.message : String(error), variant: 'destructive' });
    } finally {
      setSavingAbout(false);
    }
  };

  const update = async (patch: Partial<ChildProfileInput>, failure: string) => {
    try {
      setChild(await api.people.update('child', child.id, patch));
    } catch (error) {
      toast({ title: failure, description: error instanceof Error ? error.message : String(error), variant: 'destructive' });
    }
  };

  const handOver = () => handOverTo(child.id);
  const seeTheirApp = () => seeAs(child.id);

  return (
    <div className="space-y-6" data-testid="child-page">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar className="h-20 w-20">
          <AvatarImage src={child.likeness.avatar ?? undefined} alt={name} className="object-cover" />
          <AvatarFallback className="text-2xl">{name.charAt(0)}</AvatarFallback>
        </Avatar>
        <div className="flex-1">
          <h1 className="flex items-center gap-2 text-3xl font-bold">
            {name}’s world {child.paused && <Badge variant="outline">Paused</Badge>}
          </h1>
          {birthdayText(child.dateOfBirth) && <p className="text-muted-foreground">Born {birthdayText(child.dateOfBirth)}</p>}
        </div>
        <div className="flex flex-col items-stretch gap-2 sm:items-end">
          <Button onClick={handOver} data-testid="child-hand-over">
            <Sparkles className="mr-2 h-4 w-4" /> Hand over to {name}
          </Button>
          <Button variant="outline" onClick={seeTheirApp} data-testid="child-see-app">
            See {name}’s app
          </Button>
        </div>
      </div>
      <p className="-mt-3 text-sm text-muted-foreground">
        Hand over locks grown-up pages at once. “See {name}’s app” keeps them open for 5 minutes after your PIN, so you can look and come straight back.
      </p>

      {pilot && (
        <nav aria-label="Profile shortcuts" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {[
            ['reading', 'Reading level & voice'], ['books', 'Books'],
            ['looks', 'Photos'], ['world', 'Friends & family'],
            ['about', 'About'], ['waiting-animation', 'Waiting animation'],
          ].map(([id, label]) => (
            <a key={id} href={`#child-${id}`}
              className="flex min-h-12 items-center justify-center rounded-xl border border-teal-200 bg-white px-2 py-2 text-center text-sm font-semibold text-teal-900 shadow-sm hover:bg-teal-50 focus-visible:ring-2 focus-visible:ring-teal-700">
              {label}
            </a>
          ))}
        </nav>
      )}

      <Section title={`About ${name}`} testId="child-about">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="about-name">Name</Label>
            <Input id="about-name" value={about.displayName} onChange={(e) => setAbout({ ...about, displayName: e.target.value })} maxLength={60} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="about-birthday">Birthday</Label>
            <BirthdayPicker id="about-birthday" value={about.dateOfBirth} onChange={(dateOfBirth) => setAbout({ ...about, dateOfBirth })} />
            {!child.dateOfBirth && <p className="text-xs text-muted-foreground">Add it so the words are pitched for {name}’s age.</p>}
          </div>
        </div>
        <div className="space-y-1">
          <Label>In stories, {name} is</Label>
          <PronounPicker value={about.pronouns} onChange={(pronouns) => setAbout({ ...about, pronouns })} />
        </div>
        <div className="space-y-2">
          <Label>{name} loves</Label>
          <LikesPicker value={about.likes} onChange={(likes) => setAbout({ ...about, likes })} dateOfBirth={about.dateOfBirth} />
        </div>
        <div className="space-y-2">
          <Label>A little more</Label>
          <AboutBox name={name} value={about.description} onChange={(description) => setAbout({ ...about, description })} />
        </div>
        <div className="space-y-2">
          <Label>Keep out of stories</Label>
          <KeepOutPicker value={about.dislikes} onChange={(dislikes) => setAbout({ ...about, dislikes })} />
        </div>
        {aboutChanged && (
          <div className="flex gap-2">
            <Button onClick={saveAbout} disabled={savingAbout || !about.displayName.trim() || !about.dateOfBirth}>
              {savingAbout && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />} Save
            </Button>
            <Button variant="ghost" onClick={() => setAbout(aboutOf(child))} disabled={savingAbout}>Undo changes</Button>
          </div>
        )}
      </Section>

      <Section title={`How ${name} looks`} description="Photos are only used to draw the pictures." testId="child-looks">
        <HowTheyLook person={child} onChange={replace} />
      </Section>

      <Section title="While the story is being written" testId="child-waiting-animation">
        <WaitingAnimationPicker childId={child.id} name={name} />
      </Section>

      <World child={child} siblings={siblings} />

      <Section title={pilot ? "Reading level & voice" : "Reading aloud"} testId="child-reading">
        <ReadingLevel value={child.readingLevel} onChange={readingLevel => update({ readingLevel }, 'Could not save the reading level')} />
        <div className="space-y-1">
          <Label>Does the narrator say {name}’s name right?</Label>
          <NameCheck
            name={name}
            pronunciation={child.namePronunciation}
            voiceId={child.preferredVoiceId}
            onPronunciation={(namePronunciation) => setChild({ ...child, namePronunciation })}
          />
          {child.namePronunciation !== person?.namePronunciation && (
            <Button size="sm" onClick={async () => { await update({ namePronunciation: child.namePronunciation?.trim() || null }, 'Could not save'); await reload(); }}>
              Save how it sounds
            </Button>
          )}
        </div>
        <VoiceSelector
          child={child}
          onVoiceSelect={(preferredVoiceId) => update({ preferredVoiceId }, 'Could not change the narrator')}
          onAutoReadAloudChange={(autoReadAloud) => update({ autoReadAloud }, 'Could not change reading aloud')}
        />
        <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
          <div className="space-y-0.5">
            <Label htmlFor="spoken-turns" className="text-base font-medium">Spoken story choices</Label>
            <p className="text-sm text-muted-foreground">While {name} makes a story, each question and choice is read out, so {name} can play before reading.</p>
          </div>
          <Switch
            id="spoken-turns"
            data-testid="child-spoken-turns"
            checked={child.spokenTurns}
            onCheckedChange={(spokenTurns) => update({ spokenTurns }, 'Could not change spoken story choices')}
          />
        </div>
      </Section>

      <Section title={`${name}’s books`} testId="child-books">
        <div className="flex flex-wrap gap-4">
          <Link href={`/parent/storybooks/${child.id}`} className="inline-flex items-center gap-1 text-link hover:underline">
            <BookOpen className="h-4 w-4" /> {plural(counts.books, 'book', 'books')} →
          </Link>
          <Link href={`/parent/children/${child.id}/stories`} className="inline-flex items-center gap-1 text-link hover:underline" data-testid="child-stories-link">
            <Sparkles className="h-4 w-4" /> {plural(counts.stories, 'story', 'stories')} →
          </Link>
          {counts.hidden > 0 && (
            <Link href={`/parent/children/${child.id}/hidden`} className="inline-flex items-center gap-1 text-primary hover:underline" data-testid="child-hidden-stories">
              <EyeOff className="h-4 w-4" /> {plural(counts.hidden, 'hidden story', 'hidden stories')} →
            </Link>
          )}
        </div>
      </Section>

      <div className="flex flex-wrap gap-2 border-t pt-4">
        {childSlots && (
          <Button
            variant="outline"
            size="sm"
            onClick={async () => { await update({ paused: !child.paused }, child.paused ? 'Could not resume' : 'Could not pause'); reloadSummary(); }}
            data-testid={`child-pause-${child.id}`}
          >
            {child.paused ? <Play className="mr-2 h-4 w-4" /> : <Pause className="mr-2 h-4 w-4" />}
            {child.paused ? `Resume ${name}` : `Pause ${name}`}
          </Button>
        )}
        <DeleteButton
          item={{ id: child.id, name }}
          itemType="child"
          onDelete={async (id) => {
            await api.people.remove('child', id);
            router.push(`/parent?removed=${encodeURIComponent(id)}&name=${encodeURIComponent(name)}`);
          }}
        />
      </div>
    </div>
  );
}

/** Who is in the child's world: their own characters and the family-wide ones. */
function World({ child, siblings }: { child: ChildView; siblings: ChildView[] }) {
  const { toast } = useToast();
  const [friends, setFriends] = useState<CharacterView[] | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      setFriends(await api.people.listCharacters({ childId: child.id }));
    } catch (error) {
      toast({ title: 'Could not load their world', description: error instanceof Error ? error.message : String(error), variant: 'destructive' });
      setFriends([]);
    }
  }, [child.id, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const replace = useCallback((next?: PersonView) => {
    if (next?.kind === 'character') setFriends((all) => (all ?? []).map((f) => (f.id === next.id ? next : f)));
  }, []);

  const others = useMemo(() => {
    const names = siblings.map((s) => s.displayName);
    return names.length <= 2 ? names.join(' and ') : 'the other children';
  }, [siblings]);

  const share = async (friend: CharacterView, shared: boolean) => {
    try {
      replace(await api.people.update('character', friend.id, { childId: shared ? null : child.id }));
    } catch (error) {
      toast({ title: 'Could not change that', description: error instanceof Error ? error.message : String(error), variant: 'destructive' });
    }
  };

  const remove = async (friend: CharacterView) => {
    await api.people.remove('character', friend.id);
    setFriends((all) => (all ?? []).filter((f) => f.id !== friend.id));
    toast({ title: `${friend.displayName} won’t come back` });
  };

  return (
    <Section title={`Who’s in ${child.displayName}’s world`} description="Pets, toys, family and friends who can join the stories." testId="child-world">
      {friends === null ? (
        <LoaderCircle className="h-5 w-5 animate-spin" />
      ) : (
        <>
          {friends.length === 0 && !adding && <p className="text-sm text-muted-foreground">No one yet. Familiar faces make stories feel like home.</p>}
          <div className="space-y-3">
            {friends.map((friend) => (
              <Collapsible key={friend.id} className="rounded-lg border p-3" data-testid={`friend-${friend.id}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar className="h-12 w-12">
                    <AvatarImage src={friend.likeness.avatar ?? undefined} alt={friend.displayName} className="object-cover" />
                    <AvatarFallback>{friend.displayName.charAt(0)}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <p className="font-medium">{friend.displayName}</p>
                    <p className="text-sm text-muted-foreground">
                      {friendLabel(friend.type, friend.relationship)}
                      {friend.origin === 'story' && (friend.childId === child.id ? ` · kept by ${child.displayName}` : ' · from a story')}
                    </p>
                  </div>
                  {siblings.length > 0 && (
                    <label className="flex items-center gap-2 text-sm">
                      <Switch checked={friend.childId === null} onCheckedChange={(v) => share(friend, v)} aria-label={`Also in ${others}’s stories`} />
                      Also in {others}’s stories
                    </label>
                  )}
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" size="sm">Change <ChevronDown className="ml-1 h-4 w-4" /></Button>
                  </CollapsibleTrigger>
                </div>
                <CollapsibleContent className="space-y-4 pt-4">
                  <FriendWords friend={friend} onSaved={replace} />
                  <HowTheyLook person={friend} onChange={replace} />
                  <Button variant="ghost" size="sm" className="text-destructive" onClick={() => remove(friend)}>
                    <Trash2 className="mr-2 h-4 w-4" /> Don’t bring back
                  </Button>
                </CollapsibleContent>
              </Collapsible>
            ))}
          </div>
          {adding ? (
            <FriendForm childId={child.id} childName={child.displayName} onAdded={(f) => { setFriends((all) => [...(all ?? []), f]); setAdding(false); }} onCancel={() => setAdding(false)} />
          ) : (
            <Button variant="outline" onClick={() => setAdding(true)} data-testid="world-add">
              <Plus className="mr-2 h-4 w-4" /> Add someone
            </Button>
          )}
        </>
      )}
    </Section>
  );
}

/** A character's name and a few words about them. */
function FriendWords({ friend, onSaved }: { friend: CharacterView; onSaved: (friend: PersonView) => void }) {
  const { toast } = useToast();
  const [displayName, setDisplayName] = useState(friend.displayName);
  const [description, setDescription] = useState(friend.description ?? '');
  const [saving, setSaving] = useState(false);
  const changed = displayName.trim() !== friend.displayName || (description.trim() || null) !== friend.description;

  const save = async () => {
    setSaving(true);
    try {
      onSaved(await api.people.update('character', friend.id, { displayName: displayName.trim(), description: description.trim() || null }));
    } catch (error) {
      toast({ title: 'Could not save', description: error instanceof Error ? error.message : String(error), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <Label htmlFor={`friend-name-${friend.id}`}>Name</Label>
        <Input id={`friend-name-${friend.id}`} value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} className="max-w-xs" />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`friend-about-${friend.id}`}>A few words about {friend.displayName}</Label>
        <Textarea id={`friend-about-${friend.id}`} value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={600} />
      </div>
      {changed && (
        <Button size="sm" onClick={save} disabled={saving || !displayName.trim()}>
          {saving && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />} Save
        </Button>
      )}
    </div>
  );
}
