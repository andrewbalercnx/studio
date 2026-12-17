import { z } from 'zod';
import { generateForLibrary, getWaitingAnimationDeps } from '@/server/waiting-animations';
import { withRoute } from '@/server/http';

const Body = z.object({ name: z.string().trim().min(1).max(60), prompt: z.string().trim().min(3).max(500) });

/**
 * POST /api/admin/waiting-animations/generate — make one from a description: `{ name, prompt }`.
 * Adds it to the library as `generating` and queues the job that draws the character and animates
 * it with the dance video model (a few minutes). It joins the parents' choices once ready. Admin only.
 */
export const POST = withRoute({ auth: 'admin', body: Body, name: 'admin.waitingAnimations.generate' }, async ({ user, body }) =>
  generateForLibrary(await getWaitingAnimationDeps(), user, body)
);
