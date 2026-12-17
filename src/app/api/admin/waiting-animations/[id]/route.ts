import { z } from 'zod';
import { deleteLibraryItem, getWaitingAnimationDeps, updateLibraryItem } from '@/server/waiting-animations';
import { withRoute } from '@/server/http';

type Params = { id: string };
const Patch = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  active: z.boolean().optional(),
  order: z.number().int().optional(),
  isDefault: z.literal(true).optional(),
});

/**
 * PATCH /api/admin/waiting-animations/{id} — rename, switch on or off, reorder, or make the default
 * (`isDefault: true`; one default at a time). 409 `DEFAULT_ANIMATION` when switching the default off.
 */
export const PATCH = withRoute<'admin', typeof Patch, Params>({ auth: 'admin', body: Patch, name: 'admin.waitingAnimations.update' }, async ({ body, params }) =>
  updateLibraryItem((await getWaitingAnimationDeps()).db, params.id, body)
);

/** DELETE /api/admin/waiting-animations/{id} — delete one (not the default: 409 `DEFAULT_ANIMATION`). */
export const DELETE = withRoute<'admin', undefined, Params>({ auth: 'admin', name: 'admin.waitingAnimations.delete' }, async ({ params }) =>
  deleteLibraryItem(await getWaitingAnimationDeps(), params.id)
);
