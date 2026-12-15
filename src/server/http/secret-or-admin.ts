/**
 * Routes for automated callers that an admin may also use: the caller holds
 * `INTERNAL_API_SECRET` in `X-Internal-Secret` (as for /api/internal/dev-todos),
 * or sends a Firebase ID token with the admin claim. There is no other path.
 */
import { isInternalSecretValid } from '@/lib/internal-secret';
import { ForbiddenError, UnauthenticatedError } from '../errors';
import { isAdmin, verifyUserToken, type VerifiedUser } from './auth';

export type SecretOrAdminCaller = { kind: 'secret' } | { kind: 'admin'; uid: string; user: VerifiedUser };

export async function assertSecretOrAdmin(request: Request, env: Record<string, string | undefined> = process.env): Promise<SecretOrAdminCaller> {
  const secret = request.headers.get('X-Internal-Secret');
  if (secret !== null) {
    if (!isInternalSecretValid(secret, env.INTERNAL_API_SECRET)) throw new UnauthenticatedError('Invalid internal secret');
    return { kind: 'secret' };
  }
  const user = await verifyUserToken(request);
  if (!isAdmin(user)) throw new ForbiddenError('Admin access required');
  return { kind: 'admin', uid: user.uid, user };
}
