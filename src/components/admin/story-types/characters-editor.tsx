'use client';
import { LoaderCircle, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CHARACTER_TYPES, type StoryTypeCharacter, type StoryTypeDocument } from '@/lib/story-type-schema';

const MAX_CHARACTERS = 4;

/**
 * The story type's own characters (a coach, bandmates, a guide). Each is cast when a story starts,
 * so the child meets them and every picture draws them; arc steps and rules name them by role.
 */
export function CharactersEditor({
  storyType,
  onSave,
  onDirtyChange,
}: {
  storyType: StoryTypeDocument;
  onSave: (characters: StoryTypeCharacter[]) => Promise<void>;
  onDirtyChange?: (isDirty: boolean) => void;
}) {
  const [characters, setCharacters] = useState<StoryTypeCharacter[]>(storyType.characters ?? []);
  const [saving, setSaving] = useState(false);
  const hasChanges = JSON.stringify(characters) !== JSON.stringify(storyType.characters ?? []);

  const prevHasChanges = useRef(hasChanges);
  useEffect(() => {
    if (prevHasChanges.current !== hasChanges) {
      prevHasChanges.current = hasChanges;
      onDirtyChange?.(hasChanges);
    }
  }, [hasChanges, onDirtyChange]);

  const update = (index: number, patch: Partial<StoryTypeCharacter>) =>
    setCharacters((list) => list.map((c, i) => (i === index ? { ...c, ...patch } : c)));

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(characters.map((c) => (c.name?.trim() ? { ...c, name: c.name.trim() } : { role: c.role, type: c.type, look: c.look })));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="font-medium">Characters</h4>
          <p className="text-xs text-muted-foreground">
            Characters this kind of story brings in itself. Each joins the story when it starts and is drawn in every picture.
            Refer to them by role in the arc steps and rules (&quot;the dance coach&quot;), never by a name.
          </p>
        </div>
        {hasChanges && (
          <Button size="sm" onClick={handleSave} disabled={saving}>
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin mr-1" /> : null}
            Save Characters
          </Button>
        )}
      </div>

      {characters.map((character, index) => (
        <div key={index} className="space-y-3 rounded-md border p-3">
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label htmlFor={`character-role-${index}`}>Role</Label>
              <Input id={`character-role-${index}`} value={character.role} placeholder="the dance coach" onChange={(e) => update(index, { role: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`character-type-${index}`}>Type</Label>
              <Select value={character.type} onValueChange={(v) => update(index, { type: v as StoryTypeCharacter['type'] })}>
                <SelectTrigger id={`character-type-${index}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CHARACTER_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`character-name-${index}`}>Fixed name (optional)</Label>
              <Input
                id={`character-name-${index}`}
                value={character.name ?? ''}
                placeholder="From the story's list"
                onChange={(e) => update(index, { name: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`character-look-${index}`}>Look</Label>
            <Textarea
              id={`character-look-${index}`}
              rows={2}
              value={character.look}
              placeholder="a big friendly tiger, bright orange with bold black stripes, round goggly eyes and a huge toothy grin"
              onChange={(e) => update(index, { look: e.target.value })}
            />
          </div>
          <Button variant="ghost" size="sm" onClick={() => setCharacters((list) => list.filter((_, i) => i !== index))}>
            <Trash2 className="h-4 w-4 mr-1" /> Remove
          </Button>
        </div>
      ))}

      {characters.length < MAX_CHARACTERS && (
        <Button variant="outline" size="sm" onClick={() => setCharacters((list) => [...list, { role: '', type: 'Friend', look: '' }])}>
          <Plus className="h-4 w-4 mr-1" /> Add a character
        </Button>
      )}
    </div>
  );
}
