/**
 * Who may run creation evaluations: an admin or an automated caller holding
 * `INTERNAL_API_SECRET` (`assertSecretOrAdmin`). Every run spends model calls,
 * so there is no unauthenticated path.
 */
import { assertSecretOrAdmin } from '../../http/secret-or-admin';

export async function assertEvalCaller(request: Request, env: Record<string, string | undefined> = process.env): Promise<'secret' | 'admin'> {
  return (await assertSecretOrAdmin(request, env)).kind;
}
