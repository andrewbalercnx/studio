'use client';
import { LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { DEFAULT_CHILD_GUIDES } from '@/lib/kids-generator-presentation';
import type { StoryGenerator } from '@/lib/types';

export type ChildGuideInput = { about: string; howTo: string };

/**
 * The advice a child sees under this mode in the chooser: what it is for and
 * how to get the best story. Writers and admins may edit it (the only fields
 * of a story generator a writer may change). Left empty, the built-in default
 * shows.
 */
export function ChildGuideEditor({ generator, onSave }: { generator: StoryGenerator; onSave: (data: ChildGuideInput) => Promise<void> }) {
  const { toast } = useToast();
  const stored = { about: generator.childGuide?.about ?? '', howTo: generator.childGuide?.howTo ?? '' };
  const defaults = DEFAULT_CHILD_GUIDES[generator.id];
  const [about, setAbout] = useState(stored.about);
  const [howTo, setHowTo] = useState(stored.howTo);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setAbout(stored.about);
    setHowTo(stored.howTo);
  }, [stored.about, stored.howTo]);

  const hasChanges = about !== stored.about || howTo !== stored.howTo;

  const save = async () => {
    setSaving(true);
    try {
      await onSave({ about: about.trim(), howTo: howTo.trim() });
      toast({ title: 'Saved', description: 'The child guide is updated.' });
    } catch (error) {
      toast({ title: 'Error', description: (error as Error).message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Shown to the child under this way of making a story. Write for the youngest child who will see it: short sentences, everyday
        words, no model names. Leave a box empty to show the default.
      </p>
      <div className="space-y-2">
        <Label htmlFor={`guide-about-${generator.id}`}>What it&apos;s for</Label>
        <Textarea
          id={`guide-about-${generator.id}`}
          value={about}
          onChange={(e) => setAbout(e.target.value)}
          placeholder={defaults?.about ?? 'For when you want…'}
          rows={2}
          maxLength={200}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`guide-howto-${generator.id}`}>How to get the best story</Label>
        <Textarea
          id={`guide-howto-${generator.id}`}
          value={howTo}
          onChange={(e) => setHowTo(e.target.value)}
          placeholder={defaults?.howTo ?? 'Tap a choice or…'}
          rows={2}
          maxLength={200}
        />
      </div>
      <Button onClick={save} disabled={!hasChanges || saving}>
        {saving && <LoaderCircle className="h-4 w-4 animate-spin mr-2" />}
        Save guide
      </Button>
    </div>
  );
}
