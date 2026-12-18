'use client';

/**
 * Use a gift code (`POST /api/gifts/redeem`): on the Plan page as a "Have a gift code?" box, and on
 * the gift card's link (`/gift/{code}`) with the code filled in. Says what the gift gave.
 */
import { useState } from 'react';
import { CheckCircle2, Gift, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, formatMoney, type GiftRedeemed } from '@/lib/api';

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** What the family got, in one sentence. */
export function redeemedText(result: GiftRedeemed): string {
  if (result.credit) {
    return `${result.summary}: ${formatMoney(result.credit.amountMinor, result.credit.currency)} is now on your account and pays your next bills.`;
  }
  if (result.startsAt && result.endsAt) {
    const starts = new Date(result.startsAt).getTime() <= Date.now() + 60_000 ? 'from today' : `from ${longDate(result.startsAt)}`;
    return `${result.summary}, ${starts} until ${longDate(result.endsAt)}.`;
  }
  return `${result.summary} added to your plan.`;
}

export function RedeemGift({ initialCode = '', onRedeemed }: { initialCode?: string; onRedeemed?: (result: GiftRedeemed) => void }) {
  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GiftRedeemed | null>(null);

  const redeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !code.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const done = await api.gifts.redeem(code.trim());
      setResult(done);
      onRedeemed?.(done);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <div className="flex items-start gap-3 rounded-md border border-green-300 bg-green-50 p-3" data-testid="gift-redeemed">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
        <p className="text-green-900">Gift added. {redeemedText(result)}</p>
      </div>
    );
  }
  return (
    <form onSubmit={redeem} className="space-y-2" data-testid="redeem-gift">
      <div className="flex gap-2">
        <Input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="STORY-ABCD-2345"
          aria-label="Gift code"
          autoCapitalize="characters"
          autoComplete="off"
          className="font-mono uppercase"
        />
        <Button type="submit" disabled={busy || !code.trim()}>
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <><Gift className="mr-2 h-4 w-4" />Use gift</>}
        </Button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </form>
  );
}
