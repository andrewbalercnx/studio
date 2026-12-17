'use client';

/**
 * Admin: the ready-made waiting animations (`/api/admin/waiting-animations`). One of them is the
 * default; parents pick from the active ones for each child, and a child on a paid plan can also
 * have their own dance. See `src/server/waiting-animations`.
 */
import { useCallback, useEffect, useState } from 'react';
import { LoaderCircle, Star, Trash2, Upload } from 'lucide-react';
import { useAdminStatus } from '@/hooks/use-admin-status';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, fileToDataUrl, type WaitingAnimationAdminView } from '@/lib/api';

function Preview({ item }: { item: WaitingAnimationAdminView }) {
  return item.contentType?.startsWith('video/') ? (
    <video src={item.url} className="h-24 w-24 rounded-full object-cover" autoPlay loop muted playsInline aria-label={item.name} />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={item.url} alt={item.name} className="h-24 w-24 rounded-full object-cover" />
  );
}

export default function WaitingAnimationsAdminPage() {
  const { isAuthenticated, isAdmin, loading: authLoading } = useAdminStatus();
  const [items, setItems] = useState<WaitingAnimationAdminView[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const run = useCallback(async (key: string, call: () => Promise<WaitingAnimationAdminView[]>) => {
    setBusy(key);
    setError(null);
    try {
      setItems(await call());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) void run('load', () => api.people.waitingAnimationLibrary.list());
  }, [isAdmin, run]);

  if (authLoading) return <LoaderCircle className="m-6 h-6 w-6 animate-spin" />;
  if (!isAuthenticated || !isAdmin) return <p className="p-6">You must be an admin to view this page.</p>;

  const upload = async () => {
    if (!file || !name.trim()) return;
    const dataUrl = await fileToDataUrl(file);
    await run('upload', () => api.people.waitingAnimationLibrary.add(name.trim(), dataUrl));
    setName('');
    setFile(null);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">Waiting animations</h1>
        <p className="text-muted-foreground">
          What plays on a child&apos;s screen while the storyteller writes the next question. Parents pick one for each child; the
          default plays until they do. Children on a paid plan can also have their own dance.
        </p>
      </div>
      {error && <p className="text-red-700">{error}</p>}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Add one</CardTitle>
          <CardDescription>An MP4 or WebM video, or a GIF, WebP or PNG, up to 10 MB. Square works best: it is shown in a circle.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="wa-name">Name</Label>
            <Input id="wa-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Bouncing star" maxLength={60} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="wa-file">File</Label>
            <Input id="wa-file" type="file" accept="video/mp4,video/webm,image/gif,image/webp,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
          <Button onClick={upload} disabled={!file || !name.trim() || busy !== null}>
            {busy === 'upload' ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />} Add
          </Button>
        </CardContent>
      </Card>

      {!items ? (
        <LoaderCircle className="h-6 w-6 animate-spin" />
      ) : items.length === 0 ? (
        <p className="text-muted-foreground">No animations yet. Children see their picture while they wait.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2" data-testid="waiting-animation-library">
          {items.map((item) => (
            <li key={item.id}>
              <Card className={item.active ? '' : 'opacity-60'}>
                <CardContent className="flex gap-4 pt-6">
                  <Preview item={item} />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="font-medium">
                      {item.name} {item.isDefault && <Badge>Default</Badge>} {!item.active && <Badge variant="outline">Off</Badge>}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {!item.isDefault && (
                        <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => run(item.id, () => api.people.waitingAnimationLibrary.update(item.id, { isDefault: true }))}>
                          <Star className="mr-1 h-4 w-4" /> Make default
                        </Button>
                      )}
                      {!item.isDefault && (
                        <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => run(item.id, () => api.people.waitingAnimationLibrary.update(item.id, { active: !item.active }))}>
                          {item.active ? 'Switch off' : 'Switch on'}
                        </Button>
                      )}
                      {!item.isDefault && (
                        <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => run(item.id, () => api.people.waitingAnimationLibrary.remove(item.id))} aria-label={`Delete ${item.name}`}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
