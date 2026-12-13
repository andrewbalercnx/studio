import { z } from 'zod';
import { deletePersonalStyle, getPersonalStyle, getPersonalStyleDeps, updatePersonalStyle } from '@/server/personal-styles';
import { withRoute } from '@/server/http';

const Age = z.number().int().min(0).max(18).nullable().optional();
const PatchBody = z.object({ name: z.string().trim().min(1).max(60).optional(), ageFrom: Age, ageTo: Age });

type Params = { styleId: string };

/** GET /api/personal-styles/{styleId} — one of the family's Styles; 404 for anyone else's. */
export const GET = withRoute<'user', undefined, Params>({ auth: 'user', name: 'personalStyles.get' }, async ({ user, params }) =>
  getPersonalStyle(await getPersonalStyleDeps(), user, params.styleId)
);

/** PATCH /api/personal-styles/{styleId} — rename or set ages (`{ name?, ageFrom?, ageTo? }`). */
export const PATCH = withRoute<'user', typeof PatchBody, Params>({ auth: 'user', body: PatchBody, name: 'personalStyles.update' }, async ({ user, params, body }) =>
  updatePersonalStyle(await getPersonalStyleDeps(), user, params.styleId, body)
);

/**
 * DELETE /api/personal-styles/{styleId} — delete the Style: its picture files
 * go at once; the record of what the parent said about each picture is kept.
 * Books already made keep their pictures.
 */
export const DELETE = withRoute<'user', undefined, Params>({ auth: 'user', name: 'personalStyles.delete' }, async ({ user, params }) =>
  deletePersonalStyle(await getPersonalStyleDeps(), user, params.styleId)
);
