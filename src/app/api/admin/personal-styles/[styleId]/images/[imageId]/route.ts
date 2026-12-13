import { getPersonalStyleReviewDeps, readPersonalStyleImageAsAdmin } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

/** GET /api/admin/personal-styles/{styleId}/images/{imageId} — an uploaded picture, for review. Admin only. */
export const GET = withRoute<'admin', undefined, { styleId: string; imageId: string }>({ auth: 'admin', name: 'admin.personalStyles.image' }, async ({ params }) => {
  const file = await readPersonalStyleImageAsAdmin(await getPersonalStyleReviewDeps(), params.styleId, params.imageId);
  return new Response(new Uint8Array(file.data), { status: 200, headers: { 'Content-Type': file.contentType, 'Cache-Control': 'private, no-store' } });
});
