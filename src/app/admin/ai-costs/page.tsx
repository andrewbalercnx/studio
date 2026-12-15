'use client';

/**
 * Admin: what AI costs us (GET /api/admin/ai-costs, GET/PUT /api/admin/ai-costs/pricing), and what
 * families pay for it in AI credits, with the per-family safety cap (GET/PUT /api/admin/ai-credits).
 * The report prices the AI call logs of the last N days with the price table below it; calls
 * whose model has no price are counted as unpriced, never as free. Feeds plan and credit
 * prices (docs/sprints/purchasing/PLAN.md, phase 1a).
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { LoaderCircle } from 'lucide-react';
import { useAdminStatus } from '@/hooks/use-admin-status';
import { authFetch } from '@/lib/auth-fetch';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { AICostReport, AIPricing, ModelPrice } from '@/lib/ai-costs';
import { CREDIT_ACTIONS, CREDIT_ACTION_LABELS, type AICredits } from '@/lib/ai-credits';

type PricingView = { pricing: AIPricing; models: string[] };

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await authFetch(path, { cache: 'no-store', ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.ok) throw new Error(body?.error?.message ?? `HTTP ${response.status}`);
  return body.data as T;
}

const PRICE_FIELDS: Array<{ key: keyof ModelPrice; label: string }> = [
  { key: 'inputPerMTokUsd', label: '$ / M input tokens' },
  { key: 'outputPerMTokUsd', label: '$ / M output tokens' },
  { key: 'perImageUsd', label: '$ / image' },
  { key: 'perThousandCharsUsd', label: '$ / 1,000 chars' },
  { key: 'perClipUsd', label: '$ / clip' },
];

function money(usd: number, rate: number | null): string {
  const dollars = `$${usd.toFixed(usd < 1 ? 4 : 2)}`;
  return rate ? `${dollars} (£${(usd * rate).toFixed(usd * rate < 1 ? 4 : 2)})` : dollars;
}

function Report({ report }: { report: AICostReport }) {
  const rate = report.usdToGbp;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>All AI calls, last {report.days} days</CardDescription>
            <CardTitle>{money(report.total.usd, rate)}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {report.total.calls} calls{report.total.unpricedCalls > 0 && `, ${report.total.unpricedCalls} unpriced`}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Average per Book (pictures)</CardDescription>
            <CardTitle>{money(report.perBook.averageUsd, rate)}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {report.perBook.books} Books; most expensive {money(report.perBook.maxUsd, rate)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Average per Manuscript (a Book&apos;s words)</CardDescription>
            <CardTitle>{money(report.perManuscript.averageUsd, rate)}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {report.perManuscript.manuscripts} Manuscripts; add to the Book average for a whole Book
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Average per story</CardDescription>
            <CardTitle>{money(report.perStory.averageUsd, rate)}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {report.perStory.stories} stories; most expensive {money(report.perStory.maxUsd, rate)}
          </CardContent>
        </Card>
      </div>

      {report.unpriced.length > 0 && (
        <Card className="border-amber-400">
          <CardHeader>
            <CardTitle className="text-base">Missing prices</CardTitle>
            <CardDescription>These calls are left out of every total until the price is entered below.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="text-sm">
              {report.unpriced.map((u) => (
                <li key={u.what}>
                  {u.what}: {u.calls} calls
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">By purpose</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-1 pr-3">Purpose</th>
                <th className="py-1 pr-3 text-right">Calls</th>
                <th className="py-1 pr-3 text-right">Unpriced</th>
                <th className="py-1 pr-3 text-right">Cost</th>
                <th className="py-1 text-right">Per priced call</th>
              </tr>
            </thead>
            <tbody>
              {report.byPurpose.map((p) => (
                <tr key={p.purpose} className="border-t">
                  <td className="py-1 pr-3 font-mono">{p.purpose}</td>
                  <td className="py-1 pr-3 text-right">{p.calls}</td>
                  <td className="py-1 pr-3 text-right">{p.unpricedCalls || ''}</td>
                  <td className="py-1 pr-3 text-right">{money(p.usd, rate)}</td>
                  <td className="py-1 text-right">{p.calls > p.unpricedCalls ? money(p.usd / (p.calls - p.unpricedCalls), rate) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Families that cost the most</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-1 pr-3">Family</th>
                <th className="py-1 pr-3 text-right">Calls</th>
                <th className="py-1 text-right">Cost</th>
              </tr>
            </thead>
            <tbody>
              {report.topFamilies.map((f) => (
                <tr key={f.ownerUid} className="border-t">
                  <td className="py-1 pr-3">
                    <Link className="font-mono underline" href={`/admin/allowances?q=${encodeURIComponent(f.ownerUid)}`}>
                      {f.ownerUid}
                    </Link>
                  </td>
                  <td className="py-1 pr-3 text-right">{f.calls}</td>
                  <td className="py-1 text-right">{money(f.usd, rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

function PriceTable({ view, onSave }: { view: PricingView; onSave: (pricing: Pick<AIPricing, 'models' | 'usdToGbp'>) => Promise<void> }) {
  const [models, setModels] = useState<Record<string, Record<string, string>>>({});
  const [rate, setRate] = useState('');
  const [newModel, setNewModel] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const rows: Record<string, Record<string, string>> = {};
    for (const model of view.models) {
      const price = view.pricing.models[model] ?? {};
      rows[model] = Object.fromEntries(PRICE_FIELDS.map((f) => [f.key, price[f.key] === undefined ? '' : String(price[f.key])]));
    }
    setModels(rows);
    setRate(view.pricing.usdToGbp === null || view.pricing.usdToGbp === undefined ? '' : String(view.pricing.usdToGbp));
  }, [view]);

  const save = async () => {
    const out: Record<string, ModelPrice> = {};
    for (const [model, fields] of Object.entries(models)) {
      const price: ModelPrice = {};
      for (const f of PRICE_FIELDS) {
        const v = fields[f.key]?.trim();
        if (v) price[f.key] = Number(v);
      }
      if (Object.keys(price).length > 0) out[model] = price;
    }
    setBusy(true);
    try {
      await onSave({ models: out, usdToGbp: rate.trim() ? Number(rate) : null });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Price table (US dollars)</CardTitle>
        <CardDescription>
          Enter what each model costs from the provider&apos;s price page or bill. Blank means not priced. Until prices are saved here,
          the table holds starting guesses researched online on 14 Dec 2026 (see src/server/ai/pricing.ts for sources); check each one.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-1 pr-3">Model</th>
                {PRICE_FIELDS.map((f) => (
                  <th key={f.key} className="py-1 pr-2">
                    {f.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(models).map(([model, fields]) => (
                <tr key={model} className="border-t">
                  <td className="py-1 pr-3 font-mono text-xs">{model}</td>
                  {PRICE_FIELDS.map((f) => (
                    <td key={f.key} className="py-1 pr-2">
                      <Input
                        className="h-8 w-24"
                        inputMode="decimal"
                        value={fields[f.key] ?? ''}
                        onChange={(e) => setModels((m) => ({ ...m, [model]: { ...m[model], [f.key]: e.target.value } }))}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input className="h-9 w-72" placeholder="Add a model id, e.g. googleai/gemini-3.1-pro" value={newModel} onChange={(e) => setNewModel(e.target.value)} />
          <Button
            variant="outline"
            size="sm"
            disabled={!newModel.trim() || newModel.trim() in models}
            onClick={() => {
              setModels((m) => ({ ...m, [newModel.trim()]: {} }));
              setNewModel('');
            }}
          >
            Add model
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">£ per $1</span>
          <Input className="h-9 w-24" inputMode="decimal" placeholder="e.g. 0.79" value={rate} onChange={(e) => setRate(e.target.value)} />
          <Button size="sm" disabled={busy} onClick={save}>
            {busy ? 'Saving…' : 'Save prices'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function CreditTable({ credits, onSave }: { credits: AICredits; onSave: (next: Pick<AICredits, 'prices' | 'safetyCap'>) => Promise<void> }) {
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [perHour, setPerHour] = useState('');
  const [perDay, setPerDay] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPrices(Object.fromEntries(CREDIT_ACTIONS.map((a) => [a, String(credits.prices[a])])));
    setPerHour(String(credits.safetyCap.perHour));
    setPerDay(String(credits.safetyCap.perDay));
  }, [credits]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave({
        prices: Object.fromEntries(CREDIT_ACTIONS.map((a) => [a, Number(prices[a] || 0)])) as AICredits['prices'],
        safetyCap: { perHour: Number(perHour), perDay: Number(perDay) },
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">AI credits and the safety cap</CardTitle>
        <CardDescription>
          What each costly action costs a family in AI credits (0 makes it free), and the most AI actions one family may start per hour
          and per day whatever its plan. Stories, story turns, new Books and page retries count towards the cap without costing
          credits. Applies only while the purchasing flag is on for the family.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <table className="w-full text-sm">
          <tbody>
            {CREDIT_ACTIONS.map((a) => (
              <tr key={a} className="border-t">
                <td className="py-1 pr-3">{CREDIT_ACTION_LABELS[a].label}</td>
                <td className="py-1 pr-2">
                  <Input className="h-8 w-20" inputMode="numeric" value={prices[a] ?? ''} onChange={(e) => setPrices((p) => ({ ...p, [a]: e.target.value }))} />
                </td>
                <td className="py-1 text-muted-foreground">credits {CREDIT_ACTION_LABELS[a].per}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Safety cap: at most</span>
          <Input className="h-9 w-20" inputMode="numeric" value={perHour} onChange={(e) => setPerHour(e.target.value)} />
          <span>AI actions an hour and</span>
          <Input className="h-9 w-20" inputMode="numeric" value={perDay} onChange={(e) => setPerDay(e.target.value)} />
          <span>a day per family</span>
          <Button size="sm" disabled={busy} onClick={save}>
            {busy ? 'Saving…' : 'Save credits'}
          </Button>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}

export default function AICostsPage() {
  const { isAuthenticated, isAdmin, loading: authLoading } = useAdminStatus();
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<AICostReport | null>(null);
  const [pricing, setPricing] = useState<PricingView | null>(null);
  const [credits, setCredits] = useState<AICredits | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (window: number) => {
    setLoading(true);
    setError(null);
    try {
      const [r, p, c] = await Promise.all([
        call<AICostReport>(`/api/admin/ai-costs?days=${window}`),
        call<PricingView>('/api/admin/ai-costs/pricing'),
        call<AICredits>('/api/admin/ai-credits'),
      ]);
      setReport(r);
      setPricing(p);
      setCredits(c);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) void load(days);
  }, [isAdmin, days, load]);

  if (authLoading) return <LoaderCircle className="m-6 h-6 w-6 animate-spin" />;
  if (!isAuthenticated || !isAdmin) return <p className="p-6">You must be an admin to view this page.</p>;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">AI costs</h1>
        <p className="text-sm text-muted-foreground">
          Estimated from the AI call logs (kept 90 days) and the price table.
        </p>
      </div>
      <div className="flex items-center gap-2">
        {[7, 30, 90].map((d) => (
          <Button key={d} size="sm" variant={d === days ? 'default' : 'outline'} onClick={() => setDays(d)}>
            {d} days
          </Button>
        ))}
        {loading && <LoaderCircle className="h-4 w-4 animate-spin" />}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {report && <Report report={report} />}
      {pricing && (
        <PriceTable
          view={pricing}
          onSave={async (next) => {
            const saved = await call<PricingView>('/api/admin/ai-costs/pricing', { method: 'PUT', body: JSON.stringify(next) });
            setPricing(saved);
            setReport(await call<AICostReport>(`/api/admin/ai-costs?days=${days}`));
          }}
        />
      )}
      {credits && (
        <CreditTable
          credits={credits}
          onSave={async (next) => setCredits(await call<AICredits>('/api/admin/ai-credits', { method: 'PUT', body: JSON.stringify(next) }))}
        />
      )}
    </div>
  );
}
