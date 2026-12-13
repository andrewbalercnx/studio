import { getPersonalStyleDeps, readPersonalStyleImage, removePersonalStyleImage } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

type Params = { styleId: string; imageId: string };

/** GET /api/personal-styles/{styleId}/images/{imageId} — the picture file, for its owner (there is no public URL). */
export const GET = withRoute<'user', undefined, Params>({ auth: 'user', name: 'personalStyles.images.read' }, async ({ user, params }) => {
  const file = await readPersonalStyleImage(await getPersonalStyleDeps(), user, params.styleId, params.imageId);
  return new Response(new Uint8Array(file.data), { status: 200, headers: { 'Content-Type': file.contentType, 'Cache-Control': 'private, no-store' } });
});

/** DELETE /api/personal-styles/{styleId}/images/{imageId} — remove a picture from a draft Style; its file is deleted. */
export const DELETE = withRoute<'user', undefined, Params>({ auth: 'user', name: 'personalStyles.images.remove' }, async ({ user, params }) =>
  removePersonalStyleImage(await getPersonalStyleDeps(), user, params.styleId, params.imageId)
);
