import { describe, expect, it } from 'vitest';
import { assertSecretOrAdmin } from '../secret-or-admin';

describe('assertSecretOrAdmin', () => {
  it('lets in the internal secret or an admin, and nobody else', async () => {
    const env = { INTERNAL_API_SECRET: 's3cret-value-for-tests' };
    const req = (headers: Record<string, string>) => new Request('https://x.test/api/internal/image-styles', { headers });
    await expect(assertSecretOrAdmin(req({ 'X-Internal-Secret': 's3cret-value-for-tests' }), env)).resolves.toEqual({ kind: 'secret' });
    await expect(assertSecretOrAdmin(req({ 'X-Internal-Secret': 'wrong' }), env)).rejects.toMatchObject({ status: 401 });
    await expect(assertSecretOrAdmin(req({}), env)).rejects.toMatchObject({ status: 401 });
  });
});
