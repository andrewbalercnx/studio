'use client';

/**
 * "Preview the printed book": the pages and the cover exactly as the printer
 * will get them, made on request (GET /api/books/{id}/preview). The Book is
 * not locked and nothing is stored, so the parent can look, change and look
 * again before ordering.
 */
import { useState } from 'react';
import { BookOpen, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { authFetch } from '@/lib/auth-fetch';

type Part = 'interior' | 'cover';

export function PrintPreviewButton({ bookId, requireGuard }: { bookId: string; requireGuard: () => boolean }) {
  const { toast } = useToast();
  const [pending, setPending] = useState<Part | null>(null);

  const open = async (part: Part) => {
    if (!requireGuard()) return;
    // Open the tab now, in the click, so the browser does not block it; fill it when the PDF arrives.
    const tab = window.open('', '_blank');
    setPending(part);
    try {
      const response = await authFetch(`/api/books/${encodeURIComponent(bookId)}/preview?part=${part}`);
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error?.message ?? 'The preview could not be made.');
      }
      const url = URL.createObjectURL(await response.blob());
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch (err) {
      tab?.close();
      toast({ title: 'Could not make the preview', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="print-preview-buttons">
      <Button variant="outline" disabled={pending !== null} onClick={() => open('interior')} data-testid="preview-pages">
        {pending === 'interior' ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <BookOpen className="mr-2 h-4 w-4" />}
        {pending === 'interior' ? 'Making the preview…' : 'Preview the printed pages'}
      </Button>
      <Button variant="ghost" disabled={pending !== null} onClick={() => open('cover')} data-testid="preview-cover">
        {pending === 'cover' ? 'Making the preview…' : 'Preview the cover'}
      </Button>
    </div>
  );
}
