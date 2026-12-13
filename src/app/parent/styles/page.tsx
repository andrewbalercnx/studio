'use client';

/**
 * Your picture styles (Sprint 2 of docs/sprints/personal-styles/PLAN.md): the
 * parent makes a Style from up to five of their own pictures, saying where each
 * came from and ticking the upload statement. Everything is read and written
 * through `/api/personal-styles/**`; limits, labels and what can be changed
 * come from the server. Hidden unless the `personal_styles` flag is on.
 */
import { useCallback, useEffect, useState } from 'react';
import { LoaderCircle, Palette, Plus, Trash2, Upload, X } from 'lucide-react';
import { useFeatureFlag } from '@/hooks/use-feature-flag';
import { useToast } from '@/hooks/use-toast';
import { authFetch } from '@/lib/auth-fetch';
import { api, fileToDataUrl, StoryPicApiError, type PersonalImageOrigin, type PersonalStyleListView, type PersonalStyleView } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

/** "I found it online" is offered so the parent learns the rule; the server never accepts it. */
const FOUND_ONLINE = 'found-online';

function errorMessage(error: unknown): string {
  return error instanceof StoryPicApiError || error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

/** A picture has no public URL: fetch it with the parent's token and show it from a blob. */
function PrivatePicture({ path, alt }: { path: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    (async () => {
      try {
        const response = await authFetch(path);
        if (!response.ok) return;
        objectUrl = URL.createObjectURL(await response.blob());
        if (!cancelled) setSrc(objectUrl);
      } catch {
        // Leave the placeholder.
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className="h-full w-full object-cover" />
  ) : (
    <div className="flex h-full w-full items-center justify-center bg-muted">
      <LoaderCircle className="h-5 w-5 animate-spin text-muted-foreground" />
    </div>
  );
}

function AddPictureForm({
  style,
  list,
  onAdded,
}: {
  style: PersonalStyleView;
  list: PersonalStyleListView;
  onAdded: (style: PersonalStyleView) => void;
}) {
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [origin, setOrigin] = useState<string>('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [rightsHolder, setRightsHolder] = useState('');
  const [notes, setNotes] = useState('');
  const [attested, setAttested] = useState(false);
  const [busy, setBusy] = useState(false);

  const foundOnline = origin === FOUND_ONLINE;
  const canUpload = !!file && !!origin && !foundOnline && attested && !busy;

  const upload = async () => {
    if (!file || !canUpload) return;
    setBusy(true);
    try {
      const updated = await api.personalStyles.addImage(style.styleId, await fileToDataUrl(file), {
        origin: origin as PersonalImageOrigin,
        attestationVersion: list.statement.version,
        attested: true,
        source: { sourceUrl: sourceUrl || null, rightsHolder: rightsHolder || null, notes: notes || null },
      });
      onAdded(updated);
      setFile(null);
      setOrigin('');
      setSourceUrl('');
      setRightsHolder('');
      setNotes('');
      setAttested(false);
    } catch (error) {
      toast({ title: "We couldn't add that picture", description: errorMessage(error), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 rounded-lg border p-4">
      <div className="space-y-2">
        <Label htmlFor={`file-${style.styleId}`}>Picture (JPEG, PNG or WebP, up to 8 MB)</Label>
        <Input
          id={`file-${style.styleId}`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </div>

      <div className="space-y-2">
        <Label>Where is this picture from?</Label>
        <RadioGroup value={origin} onValueChange={setOrigin}>
          {list.origins.map((option) => (
            <div key={option.value} className="flex items-center gap-2">
              <RadioGroupItem value={option.value} id={`${style.styleId}-${option.value}`} />
              <Label htmlFor={`${style.styleId}-${option.value}`} className="font-normal">{option.label}</Label>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <RadioGroupItem value={FOUND_ONLINE} id={`${style.styleId}-${FOUND_ONLINE}`} />
            <Label htmlFor={`${style.styleId}-${FOUND_ONLINE}`} className="font-normal">I found it online</Label>
          </div>
        </RadioGroup>
        {foundOnline && (
          <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            We can&apos;t use pictures found online unless you know who made them and they&apos;ve said yes. Pick another picture,
            or ask the person who made it.
          </p>
        )}
      </div>

      {!foundOnline && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor={`url-${style.styleId}`}>Link to where it came from (optional)</Label>
            <Input id={`url-${style.styleId}`} type="url" placeholder="https://…" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`who-${style.styleId}`}>Who made it (optional)</Label>
            <Input id={`who-${style.styleId}`} value={rightsHolder} onChange={(e) => setRightsHolder(e.target.value)} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor={`notes-${style.styleId}`}>Anything else we should know (optional)</Label>
            <Textarea id={`notes-${style.styleId}`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
      )}

      <div className="flex items-start gap-2">
        <Checkbox id={`attest-${style.styleId}`} checked={attested} onCheckedChange={(value) => setAttested(value === true)} disabled={foundOnline} />
        <Label htmlFor={`attest-${style.styleId}`} className="text-sm font-normal leading-snug">
          I confirm this picture is mine to use like this. It doesn&apos;t show anyone else&apos;s characters, logos or brands, or
          photos of people outside my family.
        </Label>
      </div>

      <Button onClick={upload} disabled={!canUpload}>
        {busy ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
        Add picture
      </Button>
    </div>
  );
}

function StyleCard({
  style,
  list,
  onChanged,
  onDeleted,
}: {
  style: PersonalStyleView;
  list: PersonalStyleListView;
  onChanged: (style: PersonalStyleView) => void;
  onDeleted: (styleId: string) => void;
}) {
  const { toast } = useToast();
  const [removing, setRemoving] = useState<string | null>(null);

  const removeImage = async (imageId: string) => {
    setRemoving(imageId);
    try {
      onChanged(await api.personalStyles.removeImage(style.styleId, imageId));
    } catch (error) {
      toast({ title: "We couldn't remove that picture", description: errorMessage(error), variant: 'destructive' });
    } finally {
      setRemoving(null);
    }
  };

  const deleteStyle = async () => {
    try {
      await api.personalStyles.remove(style.styleId);
      onDeleted(style.styleId);
      toast({ title: `"${style.name}" deleted`, description: 'Its pictures have been removed.' });
    } catch (error) {
      toast({ title: "We couldn't delete that style", description: errorMessage(error), variant: 'destructive' });
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            {style.name}
            <Badge variant="secondary">{style.statusLabel}</Badge>
          </CardTitle>
          <CardDescription>
            {style.imageCount} of {style.maxImages} pictures
            {style.statusReason ? ` · ${style.statusReason}` : ''}
          </CardDescription>
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`Delete ${style.name}`}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete &quot;{style.name}&quot;?</AlertDialogTitle>
              <AlertDialogDescription>
                Its pictures are deleted straight away. Books you&apos;ve already made keep their pictures.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction onClick={deleteStyle}>Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardHeader>
      <CardContent className="space-y-4">
        {style.images.length > 0 && (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {style.images.map((image) => (
              <figure key={image.imageId} className="space-y-1">
                <div className="relative aspect-square overflow-hidden rounded-md border">
                  <PrivatePicture path={image.previewPath} alt={image.originLabel} />
                  {style.status === 'draft' ? (
                    <button
                      type="button"
                      onClick={() => removeImage(image.imageId)}
                      disabled={removing === image.imageId}
                      className="absolute right-1 top-1 rounded-full bg-background/90 p-1 shadow"
                      aria-label="Remove picture"
                    >
                      {removing === image.imageId ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <X className="h-3 w-3" />}
                    </button>
                  ) : null}
                </div>
                <figcaption className="text-xs text-muted-foreground">{image.originLabel}</figcaption>
              </figure>
            ))}
          </div>
        )}
        {style.canAddImages && <AddPictureForm style={style} list={list} onAdded={onChanged} />}
        {style.status === 'draft' && (
          <p className="text-sm text-muted-foreground">
            Checking the pictures and using the style in books comes in the next update.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export default function PersonalStylesPage() {
  const { enabled, loading: flagLoading } = useFeatureFlag('personal_styles');
  const { toast } = useToast();
  const [list, setList] = useState<PersonalStyleListView | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setList(await api.personalStyles.list());
    } catch (error) {
      toast({ title: "We couldn't load your picture styles", description: errorMessage(error), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (enabled) void load();
  }, [enabled, load]);

  const replace = (style: PersonalStyleView) =>
    setList((current) => (current ? { ...current, styles: current.styles.map((s) => (s.styleId === style.styleId ? style : s)) } : current));

  const create = async () => {
    if (!name.trim()) return;
    setCreating(true);
    try {
      await api.personalStyles.create({ name: name.trim() });
      setName('');
      await load();
    } catch (error) {
      toast({ title: "We couldn't start that style", description: errorMessage(error), variant: 'destructive' });
    } finally {
      setCreating(false);
    }
  };

  if (flagLoading) return <LoaderCircle className="h-6 w-6 animate-spin" />;
  if (!enabled) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Picture styles</CardTitle>
          <CardDescription>This isn&apos;t available yet.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Palette className="h-6 w-6" /> Your picture styles
        </h1>
        <p className="text-muted-foreground">
          Make a picture style from up to five pictures of your own, such as your children&apos;s drawings. Only your family sees it.
        </p>
      </div>

      {loading || !list ? (
        <LoaderCircle className="h-6 w-6 animate-spin" />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>New style</CardTitle>
              <CardDescription>
                You have {list.used} of {list.maxStyles} styles.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex gap-2">
              <Input
                placeholder="Name it, e.g. Our crayon drawings"
                maxLength={60}
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={!list.canCreate}
              />
              <Button onClick={create} disabled={!list.canCreate || !name.trim() || creating}>
                {creating ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                Start
              </Button>
            </CardContent>
          </Card>

          {list.styles.map((style) => (
            <StyleCard
              key={style.styleId}
              style={style}
              list={list}
              onChanged={replace}
              onDeleted={() => void load()}
            />
          ))}
        </>
      )}
    </div>
  );
}
