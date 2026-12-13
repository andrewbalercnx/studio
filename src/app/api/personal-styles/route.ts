import { z } from 'zod';
import { createPersonalStyle, getPersonalStyleDeps, listPersonalStyles } from '@/server/personal-styles';
import { ok, withRoute } from '@/server/http';

const Age = z.number().int().min(0).max(18).nullable().optional();
const CreateBody = z.object({ name: z.string().trim().min(1).max(60), ageFrom: Age, ageTo: Age });

/**
 * GET /api/personal-styles — the family's own picture Styles (not deleted),
 * newest first, with the family limit and the upload statement version.
 * Parent only (403 PARENT_ONLY in child mode); 404 FEATURE_OFF while the
 * `personal_styles` flag is off for the caller.
 */
export const GET = withRoute({ auth: 'user', name: 'personalStyles.list' }, async ({ user }) => listPersonalStyles(await getPersonalStyleDeps(), user));

/**
 * POST /api/personal-styles — start a draft Style (`{ name, ageFrom?, ageTo? }`).
 * 201 with the Style; 409 STYLE_LIMIT at the family limit (3).
 */
export const POST = withRoute({ auth: 'user', body: CreateBody, name: 'personalStyles.create' }, async ({ user, body }) =>
  ok(await createPersonalStyle(await getPersonalStyleDeps(), user, body), 201)
);
