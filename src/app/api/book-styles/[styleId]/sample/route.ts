import { getPersonalStyleDeps, readChoosableStyleSample } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/**
 * GET /api/book-styles/{styleId}/sample — the sample picture of one of the
 * family's ready Styles, for the Book chooser (child mode allowed). 404
 * `STYLE_NOT_FOUND` for anything not the caller's and ready.
 */
export const GET = withRoute<'user', undefined, { styleId: string }>({ auth: 'user', name: 'book-styles.sample' }, async ({ user, params }) => {
  const file = await readChoosableStyleSample(await getPersonalStyleDeps(), user, params.styleId);
  return new Response(new Uint8Array(file.data), { status: 200, headers: { 'Content-Type': file.contentType, 'Cache-Control': 'private, no-store' } });
});
