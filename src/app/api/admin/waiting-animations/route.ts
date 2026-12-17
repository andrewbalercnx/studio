import { z } from 'zod';
import { addToLibrary, getWaitingAnimationDeps, listLibrary } from '@/server/waiting-animations';
import { withRoute } from '@/server/http';

/** GET /api/admin/waiting-animations — the ready-made waiting animations, in order. Admin only. */
export const GET = withRoute({ auth: 'admin', name: 'admin.waitingAnimations.list' }, async () => listLibrary((await getWaitingAnimationDeps()).db));

const Body = z.object({ name: z.string().trim().min(1).max(60), dataUrl: z.string().min(1) });

/**
 * POST /api/admin/waiting-animations — add one from a file: `{ name, dataUrl }` (MP4, WebM, GIF, WebP
 * or PNG as a base64 data URL, at most 10 MB). The first one becomes the default. Admin only.
 * 400 `INVALID_FILE`, `INVALID_FILE_TYPE`, `FILE_TOO_LARGE`.
 */
export const POST = withRoute({ auth: 'admin', body: Body, name: 'admin.waitingAnimations.add' }, async ({ user, body }) =>
  addToLibrary(await getWaitingAnimationDeps(), user, body)
);
