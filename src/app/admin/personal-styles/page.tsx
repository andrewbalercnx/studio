'use client';

/**
 * Admin: family picture Styles held for a person to look at
 * (docs/sprints/personal-styles/PLAN.md, Sprint 3). The automatic check
 * refuses clear hits itself; this queue holds the uncertain ones. At the
 * pictures stage the admin decides each held picture, with the parent's
 * answer about its source beside it; at the sample stage, the sample drawn
 * in the Style. Refreshes every 30 s. Below it, takedown reports and the
 * moderation tools (pause, unpause, remove) for any family's Style.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, LoaderCircle, X } from 'lucide-react';
import { ReportsAndModeration } from '@/components/admin/personal-style-moderation';
import { PrivatePicture } from '@/components/private-picture';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { useAdminStatus } from '@/hooks/use-admin-status';
import { useToast } from '@/hooks/use-toast';
import { api, type HeldPersonalStyleView } from '@/lib/api';

type Decision = 'approve' | 'reject';

function HeldStyleCard({ style, onDone }: { style: HeldPersonalStyleView; onDone: () => void }) {
  const { toast } = useToast();
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const held = style.pictures.filter((picture) => picture.needsDecision);
  const allDecided = held.every((picture) => decisions[picture.imageId]);

  const send = async (sampleDecision?: Decision) => {
    setBusy(true);
    try {
      const result = await api.personalStyles.admin.review(
        style.styleId,
        style.holdStage === 'sample'
          ? { decision: sampleDecision, reason: reason.trim() || undefined }
          : { images: held.map((picture) => ({ imageId: picture.imageId, decision: decisions[picture.imageId] })), reason: reason.trim() || undefined }
      );
      const outcome = { ready: 'It is ready for the family.', draft: 'It went back to the family to change.', making: 'The sample is being drawn.' }[result.outcome];
      toast({ title: `"${style.name}" reviewed`, description: outcome });
      onDone();
    } catch (error) {
      toast({ title: 'Could not save the review', description: (error as Error).message, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {style.name}
          <Badge variant="secondary">{style.holdStage === 'pictures' ? 'Pictures held' : 'Sample held'}</Badge>
        </CardTitle>
        <CardDescription>
          Family {style.ownerUid} · submitted {style.submittedAt ? new Date(style.submittedAt).toLocaleString() : 'unknown'} · submission {style.submission}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {style.pictures.map((picture) => (
            <figure key={picture.imageId} className={`space-y-2 rounded-md border p-2 ${picture.needsDecision ? 'border-amber-500' : ''}`}>
              <div className="relative aspect-square overflow-hidden rounded">
                <PrivatePicture path={picture.previewPath} alt={picture.check?.summary ?? 'Uploaded picture'} />
              </div>
              <figcaption className="space-y-1 text-xs">
                <p>
                  <span className="font-medium">Parent said:</span> {picture.originLabel}
                  {picture.rightsHolder ? ` · ${picture.rightsHolder}` : ''}
                </p>
                {picture.sourceUrl && (
                  <p className="truncate">
                    <a href={picture.sourceUrl} target="_blank" rel="noreferrer" className="underline">
                      {picture.sourceUrl}
                    </a>
                  </p>
                )}
                {picture.notes && <p className="text-muted-foreground">{picture.notes}</p>}
                {picture.check && (
                  <p>
                    <span className="font-medium">Check ({picture.check.verdict}):</span> {picture.check.summary}
                    {picture.check.reasons.length > 0 ? ` ${picture.check.reasons.join(' ')}` : ''}
                  </p>
                )}
              </figcaption>
              {picture.needsDecision && (
                <div className="flex gap-2">
                  {(['approve', 'reject'] as const).map((decision) => (
                    <Button
                      key={decision}
                      size="sm"
                      variant={decisions[picture.imageId] === decision ? (decision === 'approve' ? 'default' : 'destructive') : 'outline'}
                      onClick={() => setDecisions((current) => ({ ...current, [picture.imageId]: decision }))}
                    >
                      {decision === 'approve' ? <Check className="mr-1 h-3 w-3" /> : <X className="mr-1 h-3 w-3" />}
                      {decision === 'approve' ? 'Fine to use' : 'Refuse'}
                    </Button>
                  ))}
                </div>
              )}
            </figure>
          ))}
        </div>

        {style.sample && (
          <div className="flex flex-wrap gap-4 rounded-md border border-amber-500 p-3">
            <div className="relative aspect-[4/5] w-56 overflow-hidden rounded">
              <PrivatePicture path={style.sample.previewPath} alt="Sample picture" />
            </div>
            <div className="max-w-md space-y-2 text-sm">
              <p>
                <span className="font-medium">Check:</span> {style.sample.summary} {style.sample.reasons.join(' ')}
              </p>
              <p className="text-muted-foreground">
                <span className="font-medium">Style description:</span> {style.sample.stylePrompt}
              </p>
            </div>
          </div>
        )}

        <Textarea
          placeholder="Reason the family sees if something is refused (optional)"
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        {style.holdStage === 'pictures' ? (
          <Button onClick={() => send()} disabled={busy || !allDecided}>
            {busy && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
            Save decisions
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button onClick={() => send('approve')} disabled={busy}>
              <Check className="mr-2 h-4 w-4" /> Sample is fine: make it ready
            </Button>
            <Button variant="destructive" onClick={() => send('reject')} disabled={busy}>
              <X className="mr-2 h-4 w-4" /> Refuse the sample
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminPersonalStylesPage() {
  const { isAuthenticated, isAdmin, loading: authLoading } = useAdminStatus();
  const [styles, setStyles] = useState<HeldPersonalStyleView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setStyles((await api.personalStyles.admin.held()).styles);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    void load();
    const timer = setInterval(() => void load(), 30_000);
    return () => clearInterval(timer);
  }, [isAdmin, load]);

  if (authLoading) return <LoaderCircle className="m-8 h-6 w-6 animate-spin" />;
  if (!isAuthenticated || !isAdmin) return <p className="p-6">You must be an admin to view this page.</p>;

  return (
    <div className="container mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Family picture styles</h1>
          <p className="text-sm text-muted-foreground">
            The check refuses clear hits on its own. These are the ones it was unsure about.
          </p>
        </div>
        <Link href="/admin" className="text-sm underline">
          Back to Admin
        </Link>
      </div>
      <h2 className="text-xl font-semibold">Held for review</h2>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {styles === null ? (
        <LoaderCircle className="h-6 w-6 animate-spin" />
      ) : styles.length === 0 ? (
        <p className="text-muted-foreground">Nothing is waiting.</p>
      ) : (
        styles.map((style) => <HeldStyleCard key={`${style.styleId}:${style.submission}:${style.holdStage}`} style={style} onDone={() => void load()} />)
      )}
      <ReportsAndModeration />
    </div>
  );
}
