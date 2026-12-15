import { getDb } from '@/server/data/db';
import { ok, withRoute } from '@/server/http';
import {
  patchStoryType,
  patchStoryTypeBodySchema,
  putStoryType,
  putStoryTypeBodySchema,
} from '@/server/catalog/story-type-authoring';

export const dynamic = 'force-dynamic';

type Params = { storyTypeId: string };

/**
 * PUT /api/admin/story-types/{id} — create or replace a story type from one
 * authored document `{ storyType, replace?, ifUpdatedAt? }` (src/lib/story-type-schema.ts).
 * Writers and admins. 201 when created; 409 STORY_TYPE_EXISTS without `replace`,
 * STORY_TYPE_CHANGED when `ifUpdatedAt` is stale.
 */
export const PUT = withRoute<'user', typeof putStoryTypeBodySchema, Params>(
  { auth: 'user', body: putStoryTypeBodySchema, name: 'storyTypes.put' },
  async ({ user, body, params }) => {
    const result = await putStoryType(await getDb(), { kind: 'user', user }, params.storyTypeId, body);
    return ok(result, result.created ? 201 : 200);
  }
);

/** PATCH /api/admin/story-types/{id} — change `status`, `ageFrom` or `ageTo`. Writers and admins. */
export const PATCH = withRoute<'user', typeof patchStoryTypeBodySchema, Params>(
  { auth: 'user', body: patchStoryTypeBodySchema, name: 'storyTypes.patch' },
  async ({ user, body, params }) => patchStoryType(await getDb(), { kind: 'user', user }, params.storyTypeId, body)
);
