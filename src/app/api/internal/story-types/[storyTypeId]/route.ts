import { ok, withRoute } from '@/server/http';
import { assertSecretOrAdmin, type SecretOrAdminCaller } from '@/server/http/secret-or-admin';
import { getDb } from '@/server/data/db';
import { parseEvalBody } from '@/server/creation/eval';
import {
  assertStoryTypeId,
  patchStoryType,
  patchStoryTypeBodySchema,
  putStoryType,
  putStoryTypeBodySchema,
  readStoryType,
  type StoryTypeCaller,
} from '@/server/catalog/story-type-authoring';

export const dynamic = 'force-dynamic';

type Params = { storyTypeId: string };

function idOf(params: Params): string {
  return assertStoryTypeId(params.storyTypeId);
}

function callerOf(caller: SecretOrAdminCaller): StoryTypeCaller {
  return caller.kind === 'secret' ? { kind: 'internal-secret' } : { kind: 'user', user: caller.user };
}

/** GET /api/internal/story-types/{id} — the whole document. Admin or X-Internal-Secret. */
export const GET = withRoute<'public', undefined, Params>({ auth: 'public', name: 'storyTypes.internal.read' }, async ({ request, params }) => {
  await assertSecretOrAdmin(request);
  return readStoryType(await getDb(), idOf(params));
});

/**
 * PUT /api/internal/story-types/{id} — create a story type from one document
 * `{ storyType, replace? }`; an existing one is overwritten only with
 * `replace: true`, after its previous version is kept in `history`. 201 when
 * created. Admin or X-Internal-Secret.
 */
export const PUT = withRoute<'public', undefined, Params>({ auth: 'public', name: 'storyTypes.internal.put' }, async ({ request, params }) => {
  const caller = await assertSecretOrAdmin(request);
  const id = idOf(params);
  const body = await parseEvalBody(request, putStoryTypeBodySchema);
  const result = await putStoryType(await getDb(), callerOf(caller), id, body);
  return ok(result, result.created ? 201 : 200);
});

/**
 * PATCH /api/internal/story-types/{id} — change `status` (going live needs arc
 * steps and a prompt config), `ageFrom` or `ageTo`. Admin or X-Internal-Secret.
 */
export const PATCH = withRoute<'public', undefined, Params>({ auth: 'public', name: 'storyTypes.internal.patch' }, async ({ request, params }) => {
  const caller = await assertSecretOrAdmin(request);
  const body = await parseEvalBody(request, patchStoryTypeBodySchema);
  return patchStoryType(await getDb(), callerOf(caller), idOf(params), body);
});
