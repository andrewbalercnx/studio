'use client';

import { useEffect, useState, useRef } from 'react';
import { api, formatMoney, type ChildView, type PrintOption } from '@/lib/api';
import { levels } from '@/lib/reading-level';
import { Button } from '@/components/ui/button';
import { SelectedBook, type Edition } from '@/components/orders/selected-book';
import { examples } from './reading-level';
import './family-review.css';

const shortcuts = [
  ['reading', 'Reading level & voice'], ['books', 'Books'],
  ['looks', 'Photos'], ['world', 'Friends & family'],
  ['about', 'About'], ['waiting-animation', 'Waiting animation'],
];

export function ProfileShortcuts() {
  return (
    <nav aria-label="Profile shortcuts" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {shortcuts.map(([id, label]) => (
        <a key={id} href={`#child-${id}`}
          className="flex min-h-12 items-center justify-center rounded-xl border border-teal-200 bg-white px-2 py-2 text-center text-sm font-semibold text-teal-900 shadow-sm hover:bg-teal-50 focus-visible:ring-2 focus-visible:ring-teal-700">
          {label}
        </a>
      ))}
    </nav>
  );
}

function PrintPreview({ book }: { book: Edition }) {
  const [options, setOptions] = useState<PrintOption[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    api.books.printOptions(book.id).then(data => {
      if (live) setOptions(data);
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [book.id]);
  const current = options?.find(o => o.isCurrent);
  return (
    <section className="mt-4 space-y-3 rounded-xl bg-teal-50 p-4" aria-live="polite">
      <h3 className="font-semibold">Checkout preview · one copy</h3>
      <SelectedBook book={book} />
      {failed ? <p>Print details unavailable. Try reopening review.</p>
        : !options ? <p>Checking print details…</p>
        : !current ? <p>No print format selected. Nothing has been changed.</p>
        : <>
          <p>{current.name} · {current.interiorPages} pages</p>
          {current.price && <p className="font-bold">{formatMoney(current.price.amountMinor, current.price.currency)} including UK delivery</p>}
          {!current.orderable && <p>This edition is not ready to order.</p>}
        </>}
      <p className="text-sm">Only a real order locks the words and pictures. You review the PDF proofs before paying.</p>
    </section>
  );
}

function DownloadReview({ name, book }: { name: string; book?: Edition }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [url, setUrl] = useState('');
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  async function download() {
    setBusy(true);
    setMessage('Preparing PDF…');
    setUrl('');
    try {
      // Only the visible sample text and selected preview belong in the file.
      const lines = (selector: string) => Array.from(
        document.querySelectorAll<HTMLElement>('#family-review ' + selector),
        element => element.innerText
      ).join('\n');
      const reading = lines('#child-reading :is(p, dt, dd)');
      const checkout = lines('#child-books section[aria-live] p');
      const { reviewPdf } = await import('./review-pdf');
      const result = await reviewPdf(name, reading, checkout, book?.coverUrl);
      if (!active.current) return;
      const href = URL.createObjectURL(result.blob);
      setUrl(href);
      const link = document.createElement('a');
      link.href = href;
      link.download = 'StoryPic-review.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setMessage(result.missing ? 'PDF ready without the cover image. Check Downloads.' : 'PDF ready. Check Downloads or open it here.');
    } catch {
      if (active.current) setMessage('Could not create the PDF. Try again or use your browser’s Print menu.');
    } finally {
      if (active.current) setBusy(false);
    }
  }

  return <>
    <Button type="button" disabled={busy} onClick={download}>Download PDF</Button>
    <div role="status" className="basis-full text-sm">
      {message}{' '}
      {url && <a className="underline" href={url} target="_blank" rel="noopener noreferrer">Open PDF</a>}
    </div>
  </>;
}

// No edit, address, payment or order components are mounted in this view.
export function FamilyReview({ child, onExit }: { child: ChildView; onExit: () => void }) {
  const [books, setBooks] = useState<Edition[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<Edition>();
  const [friends, setFriends] = useState('Loading…');
  useEffect(() => {
    let live = true;
    api.books.list({childId: child.id}).then(data => {
      if (!live) return;
      const editions = data.filter(b => b.childId === child.id);
      setBooks(editions);
      setSelected(editions[0]);
    }).catch(() => { if (live) setFailed(true); });
    api.people.listCharacters({childId: child.id}).then(data => {
      if (live) setFriends(String(data.length));
    }).catch(() => { if (live) setFriends('Unavailable'); });
    return () => { live = false; };
  }, [child.id]);

  return (
    <div id="family-review" className="mx-auto max-w-2xl space-y-4 text-slate-900">
      <div className="rounded-2xl bg-teal-900 p-5 text-white">
        <h1 className="text-2xl font-bold">{child.displayName} · Read-only review</h1>
        <p>Review settings without changing them or placing an order.</p>
        <div className="mt-3 flex flex-wrap gap-2 print:hidden">
          <Button variant="outline" className="bg-white text-teal-900" onClick={onExit}>Exit review</Button>
          <DownloadReview key={selected?.id ?? 'profile'} name={child.displayName} book={selected} />
        </div>
        <p className="mt-2 text-sm print:hidden">The PDF includes your child’s name, reading settings and selected cover. Open the downloaded file to print it. Share only if you choose.</p>
      </div>
      <div className="print:hidden"><ProfileShortcuts /></div>
      <section id="child-reading" className="scroll-mt-20 rounded-xl bg-white p-4">
        <h2 className="text-xl font-bold">Reading level &amp; voice</h2>
        <p>Current level · {child.readingLevel ? examples[child.readingLevel][0] : 'Automatic · match their age'}</p>
        <p>Read aloud · {child.autoReadAloud ? 'On' : 'Off'} · Spoken choices · {child.spokenTurns ? 'On' : 'Off'}</p>
        <dl className="mt-3 space-y-2">
          {levels.map(level => <div key={level} className={level === child.readingLevel ? 'rounded-lg bg-teal-50 p-2' : ''}>
            <dt className="font-semibold">{examples[level][0]}</dt>
            <dd>“{examples[level][1]}”</dd>
          </div>)}
        </dl>
      </section>
      <section id="child-books" className="scroll-mt-20 rounded-xl bg-white p-4">
        <h2 className="text-xl font-bold">Books</h2>
        {failed ? <p>Could not load books. Try reopening review.</p> : !books ? <p>Loading books…</p> : !books.length ? <p>No books yet.</p> :
          <div className="mt-2 grid gap-2 sm:grid-cols-2 print:hidden">
            {books.map(book => <button key={book.id} type="button" aria-pressed={selected?.id === book.id}
              className="min-w-0 rounded-xl border-2 p-2 aria-pressed:border-teal-700" onClick={() => setSelected(book)}>
              <SelectedBook book={book} />
            </button>)}
          </div>}
        {selected && <PrintPreview key={selected.id} book={selected} />}
      </section>
      <div className="grid gap-3 sm:grid-cols-2 print:hidden">
        {shortcuts.slice(2).map(([id,label],index) => (
          <section key={id} id={`child-${id}`} className="scroll-mt-20 rounded-xl bg-white p-4">
            <h2 className="font-bold">{label}</h2>
            {[child.photoIds.length, friends, child.displayName, child.likeness.avatarAnimation ? 'Available' : 'No animation'][index]}
          </section>
        ))}
      </div>
      <Button className="print:hidden" onClick={onExit}>Return to profile</Button>
    </div>
  );
}
