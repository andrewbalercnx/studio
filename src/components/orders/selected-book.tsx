'use client';

import { useState } from 'react';

export type Edition = { id: string; title: string | null; coverUrl: string | null; createdAt: string | null };

export function SelectedBook({ book }: { book: Edition }) {
  const [broken, setBroken] = useState<string>();
  const date = book.createdAt ? new Date(book.createdAt) : null;
  return (
    <div className="flex items-center gap-3 text-left" data-testid="selected-book">
      {book.coverUrl && broken !== book.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- private storage URL from the family library
        <img className="size-20 shrink-0 rounded-lg bg-white object-contain shadow" alt=""
          referrerPolicy="no-referrer" src={book.coverUrl} onError={() => setBroken(book.coverUrl!)} />
      ) : <span className="grid size-20 shrink-0 place-items-center rounded-lg bg-amber-50 text-center text-xs">Cover unavailable</span>}
      <div className="min-w-0">
        <p className="font-bold [overflow-wrap:anywhere]">{book.title || 'Untitled book'}</p>
        <p className="text-xs">Edition {book.id.slice(-6)}{date && Number.isFinite(date.getTime()) && ' · ' + date.toLocaleDateString('en-GB', {dateStyle:'medium'})}</p>
      </div>
    </div>
  );
}
