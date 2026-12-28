'use client';
import { useContext } from 'react';
import { Illustrated } from '@/components/phase0/theme';

import { use } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OrderForm } from '@/components/orders/order-form';
import { useUser } from '@/firebase/auth/use-user';
import { useParentGuard } from '@/hooks/use-parent-guard';

/** Web: order printed copies of a Book (slice 5.6). Parent actions ask for the PIN. */
export default function OrderBookPage({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = use(params);
  const pilot = useContext(Illustrated);
  const router = useRouter();
  const { user } = useUser();
  const { isParentGuardValidated, showPinModal } = useParentGuard();
  const requireGuard = () => {
    if (isParentGuardValidated) return true;
    showPinModal();
    return false;
  };

  return (
    <div className={pilot ? 'family-checkout min-h-screen' : 'min-h-screen bg-gradient-to-b from-amber-50 to-orange-50'}>
      <div className="container mx-auto max-w-3xl px-2 py-4">
        <Button variant="ghost" onClick={() => router.back()} className="mb-2 text-amber-800">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>
        {pilot ? <header className="family-ribbon mx-auto mb-4 max-w-xl">
          <h1 className="text-2xl font-bold">Order a printed copy</h1>
          <p className="text-sm">Check the details here. Review your PDF proofs before you pay.</p>
        </header> : <h1 className="mb-4 text-center text-2xl font-bold text-amber-900">Order a printed copy</h1>}
        <OrderForm key={bookId} bookId={bookId} defaultEmail={user?.email ?? null} requireGuard={requireGuard} />
      </div>
    </div>
  );
}
