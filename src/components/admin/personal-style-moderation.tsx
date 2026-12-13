'use client';

/**
 * Admin moderation of family picture Styles (Sprint 5 of
 * docs/sprints/personal-styles/PLAN.md): takedown reports, finding a Style by
 * Book id, Style id or family, and suspending, unsuspending or removing it
 * with a note. Every action is logged on the Style and shown here.
 */
import { useCallback, useEffect, useState } from 'react';
import { LoaderCircle, Pause, Play, Search, Trash2 } from 'lucide-react';
import { PrivatePicture } from '@/components/private-picture';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { api, type ContentReportView, type ModerationStyleView } from '@/lib/api';

function when(value: string | null): string {
  return value ? new Date(value).toLocaleString() : 'unknown';
}

function StyleModerationCard({ style, reportId, onChanged }: { style: ModerationStyleView; reportId: string | null; onChanged: (next: ModerationStyleView) => void }) {
  const { toast } = useToast();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const act = async <R extends { style: ModerationStyleView }>(label: string, run: () => Promise<R>, describe: (result: R) => string) => {
    setBusy(true);
    try {
      const result = await run();
      onChanged(result.style);
      setNote('');
      toast({ title: `${label}: "${style.name}"`, description: describe(result) });
    } catch (error) {
      toast({ title: `Could not ${label.toLowerCase()}`, description: (error as Error).message, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };
  const extra = { note: note.trim() || undefined, reportId: reportId ?? undefined };

  return (
    <Card data-testid="moderation-style">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {style.name}
          <Badge variant={style.status === 'suspended' ? 'destructive' : 'secondary'}>{style.statusLabel}</Badge>
        </CardTitle>
        <CardDescription>
          {style.styleId} · family {style.ownerUid} · made {when(style.createdAt)} · {style.bookCount} {style.bookCount === 1 ? 'book' : 'books'}
          {style.statusReason ? ` · ${style.statusReason}` : ''}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {style.pictures.map((picture) => (
            <figure key={picture.imageId} className="space-y-1 rounded-md border p-2 text-xs">
              <div className="relative aspect-square overflow-hidden rounded bg-muted">
                {picture.previewPath ? <PrivatePicture path={picture.previewPath} alt="Uploaded picture" /> : <p className="p-2 text-muted-foreground">File deleted</p>}
              </div>
              <figcaption>
                <p>{picture.originLabel}{picture.rightsHolder ? ` · ${picture.rightsHolder}` : ''}</p>
                {picture.sourceUrl && <p className="truncate underline">{picture.sourceUrl}</p>}
                <p className="text-muted-foreground">Ticked {picture.statementVersion ?? '?'} on {when(picture.attestedAt)}</p>
              </figcaption>
            </figure>
          ))}
        </div>
        {style.audit.length > 0 && (
          <div className="text-xs">
            <p className="font-medium">History</p>
            <ul className="list-disc pl-5">
              {style.audit.map((entry, i) => (
                <li key={i}>
                  {when(entry.at)}: {entry.action} by {entry.role} {entry.by}
                  {entry.reason ? ` · ${entry.reason}` : ''}
                  {entry.reportId ? ` · report ${entry.reportId}` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
        {(style.canSuspend || style.canUnsuspend || style.canRemove) && (
          <>
            <Textarea placeholder="Why (kept in the history; not shown to the family)" maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
            <div className="flex flex-wrap gap-2">
              {style.canSuspend && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    act('Paused', () => api.personalStyles.admin.suspend(style.styleId, { reason: reportId ? 'report' : 'check', ...extra }), (r) =>
                      r.notified ? 'The family has been emailed.' : 'No email could be sent to the family.'
                    )
                  }
                >
                  <Pause className="mr-2 h-4 w-4" /> Pause ({reportId ? 'report' : 'our check'})
                </Button>
              )}
              {style.canUnsuspend && (
                <Button variant="outline" disabled={busy} onClick={() => act('Unpaused', () => api.personalStyles.admin.unsuspend(style.styleId, extra), () => 'The family can use it again.')}>
                  <Play className="mr-2 h-4 w-4" /> Unpause
                </Button>
              )}
              {style.canRemove && (
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={() => act('Removed', () => api.personalStyles.admin.remove(style.styleId, extra), (r) => `${r.filesDeleted} files deleted; the rights record is kept.`)}
                >
                  <Trash2 className="mr-2 h-4 w-4" /> Remove (delete files)
                </Button>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Find any family's Style; with no search, the paused ones. */
export function FindStylesSection({ reportId, initialQuery = '' }: { reportId: string | null; initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [styles, setStyles] = useState<ModerationStyleView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const find = useCallback(async (q: string) => {
    setStyles(null);
    try {
      setStyles((await api.personalStyles.admin.find(q.trim() || undefined)).styles);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
      setStyles([]);
    }
  }, []);

  useEffect(() => {
    void find(initialQuery);
  }, [find, initialQuery]);

  const replace = (next: ModerationStyleView) => setStyles((current) => current?.map((s) => (s.styleId === next.styleId ? next : s)) ?? current);

  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Find a style</h2>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void find(query);
        }}
      >
        <Input placeholder="Book id (bk_…), style id (ps_…) or family uid; empty for paused styles" value={query} onChange={(event) => setQuery(event.target.value)} />
        <Button type="submit" variant="outline">
          <Search className="mr-2 h-4 w-4" /> Find
        </Button>
      </form>
      {reportId && <p className="text-xs text-muted-foreground">Actions are linked to report {reportId}.</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {styles === null ? (
        <LoaderCircle className="h-6 w-6 animate-spin" />
      ) : styles.length === 0 ? (
        <p className="text-muted-foreground">{query.trim() ? 'No style found.' : 'No paused styles.'}</p>
      ) : (
        styles.map((style) => <StyleModerationCard key={style.styleId} style={style} reportId={reportId} onChanged={replace} />)
      )}
    </section>
  );
}

function ReportCard({ report, onPick, onClosed }: { report: ContentReportView; onPick: () => void; onClosed: (next: ContentReportView) => void }) {
  const { toast } = useToast();
  const [outcome, setOutcome] = useState('');
  const [busy, setBusy] = useState(false);
  const close = async () => {
    setBusy(true);
    try {
      onClosed(await api.personalStyles.admin.closeReport(report.reportId, outcome.trim()));
    } catch (error) {
      toast({ title: 'Could not close the report', description: (error as Error).message, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card data-testid="content-report">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {report.name} <Badge variant={report.status === 'open' ? 'destructive' : 'secondary'}>{report.status}</Badge>
        </CardTitle>
        <CardDescription>
          {report.email} · received {when(report.createdAt)} · {report.reportId}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <p><span className="font-medium">Their work:</span> {report.work}</p>
        <p><span className="font-medium">Where they saw it:</span> {report.whereSeen}</p>
        {report.link && <p className="truncate underline">{report.link}</p>}
        {report.styleIds.length > 0 && <p><span className="font-medium">Styles acted on:</span> {report.styleIds.join(', ')}</p>}
        {report.status === 'open' ? (
          <>
            <Button variant="outline" size="sm" onClick={onPick}>Act on this report</Button>
            <Textarea placeholder="What was decided (for the record and the reply)" maxLength={2000} value={outcome} onChange={(event) => setOutcome(event.target.value)} />
            <Button size="sm" disabled={busy || !outcome.trim()} onClick={() => void close()}>Close report</Button>
          </>
        ) : (
          <p className="text-muted-foreground">Closed {when(report.closedAt)} by {report.closedBy}: {report.outcome}</p>
        )}
      </CardContent>
    </Card>
  );
}

/** Takedown reports, and the Style finder linked to the one being acted on. */
export function ReportsAndModeration() {
  const [reports, setReports] = useState<ContentReportView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    api.personalStyles.admin
      .reports()
      .then((result) => setReports(result.reports))
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div className="space-y-6">
      <section className="space-y-3" id="reports">
        <h2 className="text-xl font-semibold">Content reports</h2>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {reports === null ? (
          <LoaderCircle className="h-6 w-6 animate-spin" />
        ) : reports.length === 0 ? (
          <p className="text-muted-foreground">No reports.</p>
        ) : (
          reports.map((report) => (
            <ReportCard
              key={report.reportId}
              report={report}
              onPick={() => setPicked(report.reportId)}
              onClosed={(next) => setReports((current) => current?.map((r) => (r.reportId === next.reportId ? next : r)) ?? current)}
            />
          ))
        )}
      </section>
      <FindStylesSection reportId={picked} />
    </div>
  );
}
