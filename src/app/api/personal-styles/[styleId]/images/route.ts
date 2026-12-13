import { z } from 'zod';
import { personalImageRightsInputSchema } from '@/server/catalog';
import { addPersonalStyleImage, getPersonalStyleDeps } from '@/server/personal-styles';
import { ok, withRoute } from '@/server/http';

// An 8 MB picture is about 11 MB as base64.
const Body = z.object({ dataUrl: z.string().min(16).max(12_000_000), rights: personalImageRightsInputSchema });

/**
 * POST /api/personal-styles/{styleId}/images — add a picture to a draft Style:
 * `{ dataUrl, rights: { origin, attestationVersion, attested: true, source? } }`.
 * JPEG, PNG or WebP (checked from the bytes), ≤ 8 MB, ≤ 5 per Style. 201 with
 * the Style. 400 for a missing answer, an unticked or out-of-date statement;
 * 409 STYLE_NOT_EDITABLE, TOO_MANY_IMAGES.
 */
export const POST = withRoute<'user', typeof Body, { styleId: string }>({ auth: 'user', body: Body, name: 'personalStyles.images.add' }, async ({ user, params, body }) =>
  ok(await addPersonalStyleImage(await getPersonalStyleDeps(), user, params.styleId, body), 201)
);
