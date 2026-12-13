import { BadRequestError, ok, withRoute } from '@/server/http';
import { NotFoundError, ServiceUnavailableError } from '@/server/errors';
import { assertSecretOrAdmin } from '@/server/http/secret-or-admin';
import { imageStyleSampleFlow } from '@/ai/flows/image-style-sample-flow';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * POST /api/imageStyles/generateSample — (re)generate a Style's sample
 * (selection) image from its stylePrompt and the fixed sample scene.
 * Admin or X-Internal-Secret. Body `{ imageStyleId }`.
 */
export const POST = withRoute(
  { auth: 'public', name: 'imageStyles.generateSample' },
  async ({ request }) => {
    // Credentials first, so an unauthenticated caller learns nothing about the body rules.
    await assertSecretOrAdmin(request);
    const body = (await request.json().catch(() => undefined)) as { imageStyleId?: unknown } | undefined;
    const imageStyleId = typeof body?.imageStyleId === 'string' ? body.imageStyleId.trim() : '';
    if (!imageStyleId) throw new BadRequestError('Missing imageStyleId', { code: 'INVALID_BODY' });
    const result = await imageStyleSampleFlow({ imageStyleId });
    if (!result.ok) {
      const message = result.errorMessage ?? 'Sample generation failed';
      if (message.includes('not found')) throw new NotFoundError(message);
      throw new ServiceUnavailableError(message, { code: 'SAMPLE_FAILED' });
    }
    return ok({ imageUrl: result.imageUrl });
  },
);
