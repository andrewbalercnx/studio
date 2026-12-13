import { getPersonalStyleDeps, readPersonalStyleSample } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/** GET /api/personal-styles/{styleId}/sample — the sample picture drawn in the Style, for its owner. 404 SAMPLE_NOT_FOUND before one exists. */
export const GET = withRoute<'user', undefined, { styleId: string }>({ auth: 'user', name: 'personalStyles.sample' }, async ({ user, params }) => {
  const file = await readPersonalStyleSample(await getPersonalStyleDeps(), user, params.styleId);
  return new Response(new Uint8Array(file.data), { status: 200, headers: { 'Content-Type': file.contentType, 'Cache-Control': 'private, no-store' } });
});
