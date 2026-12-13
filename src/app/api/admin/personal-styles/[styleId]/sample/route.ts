import { getPersonalStyleReviewDeps, readPersonalStyleSampleAsAdmin } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/** GET /api/admin/personal-styles/{styleId}/sample — a Style's sample picture. Admin only. */
export const GET = withRoute<'admin', undefined, { styleId: string }>({ auth: 'admin', name: 'admin.personalStyles.sample' }, async ({ params }) => {
  const file = await readPersonalStyleSampleAsAdmin(await getPersonalStyleReviewDeps(), params.styleId);
  return new Response(new Uint8Array(file.data), { status: 200, headers: { 'Content-Type': file.contentType, 'Cache-Control': 'private, no-store' } });
});
