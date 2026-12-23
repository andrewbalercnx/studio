'use client';

/**
 * Add someone to a child's world in one short form: a name, who it is (four pictures), who a
 * family member is (the story engine uses it to get family roles right), and an optional photo
 * with the consent tick. What is added here belongs to that child; only the parent shares it with
 * the other children, from the child page.
 */
import { useEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PhotoPicker } from '@/components/parent/photo-picker';
import { photoToDataUrl } from '@/lib/photo';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useOutOfCreditsToast } from '@/components/purchases/out-of-credits';
import { api, newIdempotencyKey, type CharacterView } from '@/lib/api';
import { ConsentTick } from './HowTheyLook';
import { FamilyRolePicker, FriendTypePicker, type FriendType } from './parts';

export function FriendForm({ childId, childName, onAdded, onCancel }: { childId: string; childName: string; onAdded: (friend: CharacterView) => void; onCancel?: () => void }) {
  const { toast } = useToast();
  const outOfCredits = useOutOfCreditsToast();
  const [name, setName] = useState('');
  const [type, setType] = useState<FriendType | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const key = useRef(newIdempotencyKey());
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!photo) return setPreview(null);
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const ready = name.trim() && type && (!photo || consent);

  const save = async () => {
    if (!ready || !type) return;
    setSaving(true);
    try {
      const made = await api.people.create('character', {
        displayName: name.trim(),
        type,
        relationship: type === 'Family' ? role : null,
        childId,
        namePronunciation: null,
        pronouns: null,
        description: null,
        likes: [],
        dislikes: [],
        dateOfBirth: null,
        idempotencyKey: key.current,
      });
      const friend = photo ? await api.people.addPhoto('character', made.id, await photoToDataUrl(photo), true) : made;
      if (friend.kind !== 'character') return;
      key.current = newIdempotencyKey();
      setName('');
      setType(null);
      setRole(null);
      setPhoto(null);
      setConsent(false);
      onAdded(friend);
    } catch (error) {
      if (outOfCredits(error)) return;
      toast({ title: 'Could not add them', description: error instanceof Error ? error.message : String(error), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border p-4" data-testid="friend-form">
      <FriendTypePicker value={type} onChange={setType} />
      <div className="space-y-1">
        <Label htmlFor="friend-name">Name</Label>
        <Input id="friend-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={type === 'Pet' ? 'e.g. Biscuit' : type === 'Toy' ? 'e.g. Mr Bun' : 'Their name'} maxLength={60} />
      </div>
      {type === 'Family' && (
        <div className="space-y-1">
          <Label>Who are they to {childName}?</Label>
          <FamilyRolePicker value={role} onChange={setRole} />
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="friend-photo">A photo (optional)</Label>
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element -- a local object URL
          <img src={preview} alt="The chosen photo" className="h-20 w-20 rounded-md object-cover" data-testid="friend-photo-preview" />
        )}
        <PhotoPicker inputId="friend-photo" onFiles={(files) => setPhoto(files[0] ?? null)} disabled={saving} takeLabel={photo ? 'Take another' : 'Take a photo'} chooseLabel={photo ? 'Choose another' : 'Choose from my photos'} />
        {photo && <ConsentTick id="friend-consent" checked={consent} onChange={setConsent} />}
      </div>
      <div className="flex gap-2">
        <Button type="button" onClick={save} disabled={!ready || saving}>
          {saving && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />} Add to {childName}&apos;s world
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>Cancel</Button>
        )}
      </div>
    </div>
  );
}
