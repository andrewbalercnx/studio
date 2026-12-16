import { fetchPreviewImage, getPrintReadDb, previewPdf } from '@/server/print';
import { BadRequestError } from '@/server/errors';
import { withRoute } from '@/server/http';

/**
 * GET /api/books/{bookId}/preview?part=interior|cover — the Book as it will
 * print in its chosen template, as a PDF made now (default `interior`), with the
 * pictures scaled down for the screen (the order's print files keep full resolution).
 * Nothing is stored and the Book is not locked. Owner (or admin). 409
 * BOOK_NOT_FINISHED, BOOK_HAS_MISSING_ART, LAYOUT_NOT_SET, PRINT_NOT_READY.
 */
export const GET = withRoute<'user', undefined, { bookId: string }>(
  { auth: 'user', name: 'books.preview' },
  async ({ user, params, request }) => {
    const part = new URL(request.url).searchParams.get('part') ?? 'interior';
    if (part !== 'interior' && part !== 'cover') throw new BadRequestError('part is interior or cover', { code: 'INVALID_PART' });
    const pdf = await previewPdf(await getPrintReadDb(), user, params.bookId, part, fetchPreviewImage);
    return new Response(Buffer.from(pdf.bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${params.bookId}-${part}-preview.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    });
  }
);
