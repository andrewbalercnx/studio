/**
 * Who may run creation evaluations: an admin (Firebase ID token with the admin
 * claim) or an automated caller holding `INTERNAL_API_SECRET` in
 * `X-Internal-Secret` (as for /api/internal/dev-todos). Every run spends model
 * calls, so there is no unauthenticated path.
 */
import { isInternalSecretValid } from '@/lib/internal-secret';
import { ForbiddenError, UnauthenticatedError } from '../../errors';
import { isAdmin, verifyUserToken } from '../../http/auth';

export async function assertEvalCaller(request: Request, env: Record<string, string | undefined> = process.env): Promise<'secret' | 'admin'> {
  const secret = request.headers.get('X-Internal-Secret');
  if (secret !== null) {
    if (!isInternalSecretValid(secret, env.INTERNAL_API_SECRET)) throw new UnauthenticatedError('Invalid internal secret');
    return 'secret';
  }
  const user = await verifyUserToken(request);
  if (!isAdmin(user)) throw new ForbiddenError('Admin access required');
  return 'admin';
}
