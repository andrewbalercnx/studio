'use client';

/**
 * Admin: every gift paid for (`GET /api/admin/gifts`), newest first: what was bought, by whom, its
 * code and whether it has been used, has expired or was voided. An admin can void a gift (its code
 * stops; a used gift's lots end or its credit is taken back) or give an unused one a new code,
 * emailed to the buyer (`POST /api/admin/gifts/{id}/void`, `…/reissue`). See `src/server/gifts`.
 */
import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { useAdminStatus } from '@/hooks/use-admin-status';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, formatMoney, type GiftAdminView } from '@/lib/api';

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export default function GiftsAdminPage() {
  const { isAuthenticated, isAdmin, loading } = useAdminStatus();
  const [gifts, setGifts] = useState<GiftAdminView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (gift: GiftAdminView, action: 'void' | 'reissue') => {
    const question =
      action === 'void'
        ? gift.status === 'redeemed'
          ? `Void this used gift? The family loses what is left of it${gift.redeemedAs === 'credit' ? ' (the credit is taken back)' : ''}. This doesn't refund the buyer: do that in Stripe. Why?`
          : "Void this gift? Its code stops working. This doesn't refund the buyer: do that in Stripe. Why?"
        : 'Give this gift a new code? The old one stops working and the buyer is emailed the new one. Why?';
    const reason = window.prompt(question)?.trim();
    if (!reason) return;
    setBusy(`${gift.id}:${action}`);
    setError(null);
    try {
      const updated = action === 'void' ? await api.gifts.adminVoid(gift.id, reason) : await api.gifts.adminReissue(gift.id, reason);
      setGifts((list) => list?.map((g) => (g.id === updated.id ? updated : g)) ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    if (isAdmin) api.gifts.adminList().then(setGifts).catch((e) => setError(e instanceof Error ? e.message : 'Could not load gifts'));
  }, [isAdmin]);

  if (loading) return <LoaderCircle className="m-6 h-6 w-6 animate-spin" />;
  if (!isAuthenticated || !isAdmin) return <p className="p-6">You must be an admin to view this page.</p>;

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6">
      <div>
        <h1 className="text-2xl font-bold">Gifts</h1>
        <p className="text-muted-foreground">Gift codes bought at /gifts. A code works for 24 months. A full refund or a dispute in Stripe voids a gift, used or not.</p>
      </div>
      {error && <p className="text-red-700">{error}</p>}
      {!gifts ? (
        <LoaderCircle className="h-6 w-6 animate-spin" />
      ) : gifts.length === 0 ? (
        <p className="text-muted-foreground">No gifts bought yet.</p>
      ) : (
        <table className="w-full text-sm" data-testid="gifts-table">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="py-2">Paid</th>
              <th>Gift</th>
              <th>Code</th>
              <th>Buyer</th>
              <th>Amount</th>
              <th>State</th>
              <th>Expires / used</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {gifts.map((g) => (
              <tr key={g.id} className="border-t">
                <td className="py-2">{day(g.paidAt)}</td>
                <td>{g.productName}</td>
                <td className="font-mono">{g.code ?? ''}</td>
                <td>{g.buyerEmail ?? g.buyerUid ?? ''}</td>
                <td>{g.amountPaidMinor === null ? '' : formatMoney(g.amountPaidMinor, g.currency)}</td>
                <td>
                  <Badge variant={g.status === 'void' || g.expired ? 'destructive' : g.status === 'redeemed' ? 'secondary' : 'outline'}>
                    {g.expired ? 'expired' : g.status === 'void' && g.voidReason ? `void (${g.voidReason})` : g.status}
                  </Badge>
                  {g.creditTakeBack === 'failed' && <p className="text-xs text-red-700">Credit not taken back: do it in Stripe</p>}
                  {g.mode !== 'live' && <span className="ml-1 text-xs text-muted-foreground">{g.mode}</span>}
                </td>
                <td>
                  {g.status === 'paid'
                    ? day(g.expiresAt)
                    : g.status === 'redeemed'
                      ? `Used ${day(g.redeemedAt)}${g.redeemedAs === 'credit' ? ' as credit' : ''} by ${g.redeemedBy ?? ''}`
                      : ''}
                </td>
                <td className="whitespace-nowrap text-right">
                  {g.canReissue && (
                    <Button size="sm" variant="outline" className="mr-1" disabled={busy !== null} onClick={() => act(g, 'reissue')}>
                      {busy === `${g.id}:reissue` ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'New code'}
                    </Button>
                  )}
                  {g.canVoid && (
                    <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => act(g, 'void')}>
                      {busy === `${g.id}:void` ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Void'}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
