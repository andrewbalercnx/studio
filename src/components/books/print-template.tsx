'use client';

/**
 * The parent ties a print template to a finished Book (ADR-0011: the parent
 * picks the Layout). The Book's pictures never change: the server makes a
 * print copy of each at the template's picture shape (cropped, or extended by
 * the image model when the shapes are far apart), free of charge. The list is
 * the server's: templates this Book fits, cheapest first. Only priced ones can
 * be chosen; the others are listed greyed out so it is clear they exist, with
 * a hint for admins on what links a template to its price.
 */
import { useEffect, useState } from 'react';
import { LoaderCircle, Ruler } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { api, formatMoney, type PrintOption } from '@/lib/api';
import type { BookPrintState, BookStatus } from '@/lib/books/types';

export function PrintTemplate({
  bookId,
  layoutId,
  status,
  print,
  requireGuard,
  admin = false,
}: {
  bookId: string;
  layoutId: string | null;
  status: BookStatus;
  print: BookPrintState | null;
  requireGuard: () => boolean;
  admin?: boolean;
}) {
  const { toast } = useToast();
  const [options, setOptions] = useState<PrintOption[] | null>(null);
  const [selected, setSelected] = useState<string>(layoutId ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.books
      .printOptions(bookId)
      .then((opts) => !cancelled && setOptions(opts))
      .catch(() => !cancelled && setOptions([]));
    return () => {
      cancelled = true;
    };
  }, [bookId, layoutId]);

  const priced = options?.filter((o) => o.price) ?? [];
  // One orderable size: it is the parent's choice already.
  const only = options && options.length === 1 && priced.length === 1 ? priced[0] : null;

  useEffect(() => setSelected(layoutId ?? only?.layoutId ?? ''), [layoutId, only?.layoutId]);

  const current = options?.find((o) => o.layoutId === layoutId) ?? null;
  const choice = options?.find((o) => o.layoutId === selected && o.price) ?? null;
  const mine = print && print.layoutId === layoutId ? print : null;
  const preparing = mine?.status === 'preparing';
  const needsRetry = !!layoutId && (!mine || mine.status === 'failed' || mine.status === 'partial');
  const locked = status === 'locked';

  const use = async () => {
    if (!choice || !requireGuard()) return;
    setSaving(true);
    try {
      await api.books.setLayout(bookId, choice.layoutId);
      toast({ title: `Preparing the pictures for ${choice.name}`, description: 'Your book stays exactly as it is.' });
    } catch (err) {
      toast({ title: 'Could not use that print template', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  let state: string | null = null;
  if (mine?.status === 'preparing') state = `Preparing the pictures for print: ${mine.done} of ${mine.total}.`;
  else if (mine?.status === 'ready') state = 'The pictures for print are ready. Check them in the preview below.';
  else if (mine) state = `${mine.failed} of ${mine.total} pictures could not be prepared for print.`;

  return (
    <div className="w-full space-y-3" data-testid="print-template">
      <div className="flex items-center gap-2 font-medium text-amber-900">
        <Ruler className="h-4 w-4" />
        Size:{' '}
        <span data-testid="print-template-current">{layoutId ? (current?.name ?? layoutId) : only ? only.name : 'not chosen yet'}</span>
      </div>
      {state && <p className="text-sm text-amber-900" data-testid="print-template-state">{state}</p>}

      {!options ? (
        <LoaderCircle className="h-5 w-5 animate-spin text-amber-500" />
      ) : locked ? (
        <p className="text-sm text-muted-foreground">This book has a print order, so its size can&apos;t change now.</p>
      ) : status === 'partial' ? (
        <p className="text-sm text-muted-foreground">Draw the missing pictures again before choosing a size.</p>
      ) : status !== 'ready' ? (
        <p className="text-sm text-muted-foreground">You can choose a size once the pictures are finished.</p>
      ) : options.length === 0 ? (
        <div className="space-y-1 text-sm text-muted-foreground" data-testid="print-template-none">
          <p>No print template fits a book of this length yet.</p>
          {admin && <p>Admin: add a print template (Admin → Print Layouts) whose page rules allow this many pages.</p>}
        </div>
      ) : only ? (
        <>
          <p className="text-sm text-muted-foreground">
            {only.trim.widthIn} × {only.trim.heightIn} in · {only.interiorPages} pages ·{' '}
            {formatMoney(only.price!.amountMinor, only.price!.currency)} a copy. Each picture gets a copy shaped for the
            printed page, free of charge; your book stays exactly as it is.
          </p>
          {layoutId !== only.layoutId ? (
            <Button disabled={saving} onClick={use} data-testid="print-template-use">
              Get it ready to print
            </Button>
          ) : (
            needsRetry && (
              <Button variant="outline" disabled={saving} onClick={use} data-testid="print-template-retry">
                Prepare the pictures for print again
              </Button>
            )
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Pick the size and shape for a printed copy. Your book stays exactly as it is: each picture gets a copy shaped
            for the printed page, free of charge.
          </p>
          {priced.length === 0 && (
            <div className="space-y-1 text-sm text-amber-900" data-testid="print-template-unpriced">
              <p>These templates fit this book, but none can be ordered yet because none has a price.</p>
              {admin && (
                <p className="text-muted-foreground">
                  Admin: a template is priced when its print product (Admin → Print Layouts, printProductId) is linked from an
                  active Product with an active one-off Price (Admin → Products, &ldquo;Linked PrintProduct ID&rdquo;).
                </p>
              )}
            </div>
          )}
          <div className="space-y-2" role="radiogroup" aria-label="Print template">
            {options.map((o) => (
              <button
                key={o.layoutId}
                type="button"
                role="radio"
                aria-checked={o.layoutId === selected}
                aria-disabled={!o.price}
                disabled={!o.price}
                onClick={() => setSelected(o.layoutId)}
                className={`flex w-full items-center justify-between rounded-md border p-3 text-left ${o.layoutId === selected ? 'border-amber-500 bg-amber-50' : 'border-border'} ${o.price ? '' : 'cursor-not-allowed opacity-60'}`}
              >
                <span>
                  <span className="block font-medium text-amber-900">
                    {o.name}
                    {o.isCurrent ? ' (chosen)' : ''}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {o.trim.widthIn} × {o.trim.heightIn} in · {o.interiorPages} pages{o.leavesPerSpread === 2 ? ' · words and pictures on facing pages' : ''}
                  </span>
                </span>
                <span className={o.price ? 'font-semibold text-amber-900' : 'text-sm text-muted-foreground'}>
                  {o.price ? formatMoney(o.price.amountMinor, o.price.currency) : 'Not available to order yet'}
                </span>
              </button>
            ))}
          </div>
          {choice && choice.layoutId === layoutId && needsRetry ? (
            <Button variant="outline" disabled={saving} onClick={use} data-testid="print-template-retry">
              Prepare the pictures for print again
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={!choice || choice.layoutId === layoutId || saving || preparing}
              onClick={use}
              data-testid="print-template-use"
            >
              Use this template
            </Button>
          )}
        </>
      )}
    </div>
  );
}
