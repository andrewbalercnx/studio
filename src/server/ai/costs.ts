/**
 * The AI cost report for /admin/ai-costs (docs/sprints/purchasing/PLAN.md, phase 1a): what the
 * AI calls of the last N days cost, by purpose, per Book, per story and by family, priced with
 * `config/aiPricing` when the report is read. Logs expire after 90 days, so that is the widest window.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { Timestamp } from 'firebase-admin/firestore';
import type { AICostReport, CostLine } from '@/lib/ai-costs';
import { estimateCallCost, type AICallKind, type AIPricing, type CostedCall } from './pricing';

export const MAX_REPORT_DAYS = 90;

export type { AICostReport, CostLine } from '@/lib/ai-costs';

/** One `aiFlowLogs` entry, as far as the report reads it. */
export type LoggedCall = CostedCall & {
  purpose: string | null;
  bookId: string | null;
  manuscriptId: string | null;
  storyId: string | null;
  ownerUid: string | null;
};

const empty = (): CostLine => ({ calls: 0, usd: 0, unpricedCalls: 0 });

function add(line: CostLine, usd: number | null): void {
  line.calls += 1;
  if (usd === null) line.unpricedCalls += 1;
  else line.usd += usd;
}

function perItem(totals: Map<string, number>) {
  const values = [...totals.values()];
  return {
    count: values.length,
    averageUsd: values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0,
    maxUsd: values.length ? Math.max(...values) : 0,
  };
}

/** Build the report from logged calls. Pure. */
export function buildCostReport(calls: LoggedCall[], pricing: AIPricing, window: { from: Date; to: Date; days: number }): AICostReport {
  const total = empty();
  const unpriced = new Map<string, number>();
  const byPurpose = new Map<string, CostLine>();
  const byBook = new Map<string, number>();
  const byStory = new Map<string, number>();
  const byManuscript = new Map<string, number>();
  const byFamily = new Map<string, CostLine>();

  for (const call of calls) {
    const cost = estimateCallCost(call, pricing);
    const usd = cost.usd;
    add(total, usd);
    if (usd === null && 'unpriced' in cost) unpriced.set(cost.unpriced, (unpriced.get(cost.unpriced) ?? 0) + 1);
    const purpose = call.purpose ?? 'other';
    if (!byPurpose.has(purpose)) byPurpose.set(purpose, empty());
    add(byPurpose.get(purpose)!, usd);
    if (call.ownerUid) {
      if (!byFamily.has(call.ownerUid)) byFamily.set(call.ownerUid, empty());
      add(byFamily.get(call.ownerUid)!, usd);
    }
    if (usd !== null && call.bookId) byBook.set(call.bookId, (byBook.get(call.bookId) ?? 0) + usd);
    if (usd !== null && !call.bookId && call.manuscriptId) byManuscript.set(call.manuscriptId, (byManuscript.get(call.manuscriptId) ?? 0) + usd);
    if (usd !== null && call.storyId) byStory.set(call.storyId, (byStory.get(call.storyId) ?? 0) + usd);
  }

  const books = perItem(byBook);
  const stories = perItem(byStory);
  const manuscripts = perItem(byManuscript);
  return {
    from: window.from.toISOString(),
    to: window.to.toISOString(),
    days: window.days,
    usdToGbp: pricing.usdToGbp ?? null,
    total,
    unpriced: [...unpriced.entries()].map(([what, n]) => ({ what, calls: n })).sort((a, b) => b.calls - a.calls),
    byPurpose: [...byPurpose.entries()].map(([purpose, line]) => ({ purpose, ...line })).sort((a, b) => b.usd - a.usd || b.calls - a.calls),
    perBook: { books: books.count, averageUsd: books.averageUsd, maxUsd: books.maxUsd },
    perStory: { stories: stories.count, averageUsd: stories.averageUsd, maxUsd: stories.maxUsd },
    perManuscript: { manuscripts: manuscripts.count, averageUsd: manuscripts.averageUsd, maxUsd: manuscripts.maxUsd },
    topFamilies: [...byFamily.entries()]
      .map(([ownerUid, line]) => ({ ownerUid, ...line }))
      .sort((a, b) => b.usd - a.usd || b.calls - a.calls)
      .slice(0, 20),
  };
}

const KINDS: AICallKind[] = ['text', 'image', 'tts', 'video'];

/** Map a stored log to what the report reads. Logs from before `kind` was recorded that carry an image are images. */
export function loggedCallFrom(data: Record<string, unknown>): LoggedCall {
  const kind = KINDS.includes(data.kind as AICallKind) ? (data.kind as AICallKind) : data.imageUrl ? 'image' : null;
  const units = (data.units as LoggedCall['units']) ?? (kind === 'image' && data.status === 'success' ? { images: 1 } : null);
  const str = (v: unknown) => (typeof v === 'string' && v ? v : null);
  return {
    modelName: str(data.modelName),
    kind,
    status: str(data.status),
    usage: (data.usage as LoggedCall['usage']) ?? null,
    units,
    purpose: str(data.purpose),
    bookId: str(data.bookId),
    manuscriptId: str(data.manuscriptId),
    storyId: str(data.storyId),
    ownerUid: str(data.parentId),
  };
}

/** Read the last `days` of logs and price them. */
export async function aiCostReport(db: Firestore, pricing: AIPricing, days: number, now: Date = new Date()): Promise<AICostReport> {
  const window = Math.min(Math.max(Math.round(days), 1), MAX_REPORT_DAYS);
  const from = new Date(now.getTime() - window * 24 * 60 * 60 * 1000);
  const snapshot = await db
    .collection('aiFlowLogs')
    .where('createdAt', '>=', Timestamp.fromDate(from))
    .select('modelName', 'kind', 'status', 'usage', 'units', 'imageUrl', 'purpose', 'bookId', 'manuscriptId', 'storyId', 'parentId')
    .get();
  return buildCostReport(snapshot.docs.map((doc) => loggedCallFrom(doc.data())), pricing, { from, to: now, days: window });
}
